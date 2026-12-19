// revolucionstyle.com/decor/artifacts/ashtray/ashtray.spec.ts
//
// THE ASHTRAY, AS AN ARTIFACT DIRECTORY (plan 5.1, 9.3 W2-06). It states
// what the contract asks (a role, a schema, a still, fixtures) and conforms;
// its colours are the look's; its shapes keep the budget and are the parts
// asked for (rests cut across the rim, round-bottomed and wide enough for the
// stoutest cigar, a bowl the ash lies in, a foot it stands on); a cigar laid
// in a rest has its head out over the rim and its lit foot over the bowl;
// its words are a sound fragment in every locale; its bee offers the word
// with its role and brings the ashtray only when the registry is asked to;
// and nothing in the directory reaches into another artifact or holds a
// colour of its own.
//
// AND IT IS MADE AND PRESSED, with a lent library that only writes down what
// it was asked (as the pen's spec does): it conforms with a lent context; a
// press empties it when it holds ash and rocks it when it holds none, and
// the ash is never kept on the tile (it is the entry's: its burn time lays
// it in the bowl); one press deeper what it can be is laid out in front of
// it, the one it is raised, a press on one makes it that and keeps it, and
// every change is a named act a route with no pointer can do; it says what
// it shows (`showing`) after every change, so a frame that makes it again
// makes it as it stands; it is lifted under the pointer and in the hand,
// its shadow letting go, lighter; less motion makes every move arrive at
// once; a change of tier or look makes it again; and letting it go twice is
// safe. What it looks like is proved by stills (the W2-06 report), not here.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import type * as P from '@pixi/3d'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DECOR_REGISTRY_KEY, DecorRegistry, conformDecor, decorDefaults, decorRole, isDecorSeat, seatTakes, type DecorContext, type DecorValue } from '../../kit/decor.js'
import { seatFrame } from '../../stage/stage-room.js'
import { CIGAR_DEFAULT_VITOLA, CIGAR_VITOLAS, cigarLength, cigarRadius, type CigarVitola } from '../../../cigar/cigar-form.js'
import type { DecorScene } from '../../kit/scene.js'
import { BURN_TINT, EVENING_LOOK, KEY_FROM, LOOK, MATERIAL_TINT, TIERS, lookWith } from '../../look/journal-look.js'
import { shadowFall } from '../../look/light.js'
import { fragmentProblems, paths, shippedLocales, type Words } from '../../../journal/words/assemble-words.mjs'
import {
  ASH_MAP, ASH_PER_MINUTE, ASHTRAY_CHOICE_LABEL, ASHTRAY_DROP, ASHTRAY_HOLD, ASHTRAY_MINUTES_WORD, ASHTRAY_PART_LABEL, ASHTRAY_REST, ASHTRAY_REST_SHADOW, ASHTRAY_REST_SHADOWS, ASHTRAY_SCHEMA,
  ASH_CRUST, GLAZE_MAP, LIFTED_SHADE, ashOfMinutes, minutesHeld, paintAsh, paintGlaze,
  ashtrayDecor, ashtrayShade, ashtrayTones, makeAshtray, rockAt, type AshtrayInstance, type AshtrayProps,
} from './ashtray-decor.js'
import {
  ASH, ASH_PIECE, ASHTRAY, ASHTRAY_BANDS, CIGAR_BOX, REST_ROOM, RESTED_UNDER, restSeatName, ASHTRAY_EXTENT, ASHTRAY_MADE, ASHTRAY_RESTS, DEPTH_EXTENT, DEPTH_SHIFT, FOOT_OVER, GLASS_STREAK, PIECE_BANDS, REST, REST_ANGLES,
  ashBed, ashBedArrays, ashLaid, ashPieces, ashtrayOutline, ashtrayRests, ashtraySamples, ashtrayTriangles, bedPoint, cigarInRest, columnAngles, cutHeight, floorAt, nearPiece, restCut, turnAshtray,
} from './ashtray-shape.js'
import { ashtrayFixtures } from './ashtray.fixtures.js'
import { ASHTRAY_KEYS, ashtrayChangeKey, ashtrayChoiceKey, ashtrayDescribed, ashtrayEnglish, ashtrayWord } from './ashtray-words.js'

const here = dirname(fileURLToPath(import.meta.url))
const ARTIFACTS = resolve(here, '..')
const BEE_KEY = '@revolucionstyle.com/AshtrayDecorDrone'

/** CT10: what one artifact may draw. */
const TRIANGLE_BUDGET = 20_000

/** A gordo, the stoutest cigar the cigar knows: 60 ring, in centimetres. */
const GORDO_RADIUS = (60 / 64) * 2.54 / 2
/** A robusto: five inches, 50 ring. */
const ROBUSTO = { length: 5 * 2.54, radius: (50 / 64) * 2.54 / 2 }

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

/** The modules a source runs at load (type-only imports are erased). */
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

const rgb = (hex: string): number[] => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }

// ── what it states ────────────────────────────────────────────────────

describe('the ashtray', () => {
  it('states its role, its schema, its depth and its still, and conforms with its fixtures', () => {
    expect(ashtrayDecor.name).toBe('ashtray')
    expect(ashtrayDecor.role).toBe('prop')
    expect(decorRole(ashtrayDecor)).toBe('prop')
    expect(Object.keys(ashtrayDecor.schema).sort()).toEqual(['ash', 'made', 'rests'])
    expect(decorDefaults(ASHTRAY_SCHEMA)).toEqual({ made: 'red', rests: 'two', ash: 0 })
    expect(ashtrayDecor.depth).toBe('ashtray')
    expect(ashtrayDecor.still).toEqual({ at: 1 })
    // It tells the page nothing: it never writes on the sheet.
    expect(ashtrayDecor.aspect).toBeUndefined()
    expect(conformDecor(ashtrayDecor, ashtrayFixtures)).toEqual([])
  })

  it('shows every make, both sets of rests, and the bowl clean, part full and full among its fixtures', () => {
    const all = ashtrayFixtures.map(fixture => ({ ...decorDefaults(ASHTRAY_SCHEMA), ...fixture.props }))
    expect([...new Set(all.map(props => props.made))].sort()).toEqual([...ASHTRAY_MADE].sort())
    expect([...new Set(all.map(props => props.rests))].sort()).toEqual([...ASHTRAY_RESTS].sort())
    const ash = all.map(props => props.ash)
    expect(ash).toContain(0)
    expect(ash).toContain(1)
    expect(ash.some(amount => amount > 0 && amount < 1)).toBe(true)
  })

  it('never sways on its own, and is seen from in front and above', () => {
    expect(ASHTRAY_REST.sway).toBe(0)
    expect(ASHTRAY_REST.yaw).toBe(0)
    expect(Math.abs(ASHTRAY_REST.pitch)).toBeGreaterThan(0.3)
  })

  it('is called and explained by its own keys, in its own English', () => {
    expect(ashtrayDecor.labelKey).toBe(ASHTRAY_KEYS.label)
    expect(ashtrayDecor.hintKey).toBe(ASHTRAY_KEYS.hint)
    expect(ashtrayDecor.label).toBe('an ashtray')
    expect(ashtrayDecor.hint).toBe(ashtrayEnglish(ASHTRAY_KEYS.hint))
  })
})

// ── its colours are the look's ────────────────────────────────────────

describe('the ashtray\'s colours', () => {
  it('glazes in the house red as its own pigment, the same in every room, or the look\'s cream; glass has no glaze', () => {
    expect(ashtrayTones(LOOK, 'red').glaze).toBe(LOOK.nameRed)
    // The evening relights it; it never repaints it a coral.
    expect(ashtrayTones(lookWith(EVENING_LOOK), 'red').glaze).toBe(LOOK.nameRed)
    expect(ashtrayTones(LOOK, 'cream').glaze).toBe(MATERIAL_TINT.ceramic.glaze)
    expect(ashtrayTones(LOOK, 'glass').glaze).toBeNull()
    // Only what has a role in the look: no stone until the look has a stoneware.
    expect([...ASHTRAY_MADE]).toEqual(['red', 'cream', 'glass'])
  })

  it('glazes its bowl a step below the cream glaze, so it never outshines the paper and ash shows in it; the gilt is the look\'s brass', () => {
    const luminance = (hex: string): number => { const [r, g, b] = rgb(hex); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! }
    for (const made of ['red', 'cream'] as const) {
      const tones = ashtrayTones(LOOK, made)
      expect(luminance(tones.well!)).toBeLessThan(luminance(MATERIAL_TINT.ceramic.glaze) * 0.95)
      expect(luminance(tones.well!)).toBeLessThan(luminance(MATERIAL_TINT.paper.sheet))
      expect(luminance(tones.wellDeep!)).toBeLessThan(luminance(tones.well!))
      expect(luminance(tones.pooled!)).toBeLessThan(luminance(tones.glaze!))
      expect(tones.gilt).toBe(MATERIAL_TINT.brass.base)
    }
    expect(ashtrayTones(LOOK, 'glass').well).toBeNull()
    const tones = ashtrayTones(LOOK, 'red')
    expect(tones.ashPale).toBe(BURN_TINT.ash.pale)
    expect(tones.ashDeep).toBe(BURN_TINT.ash.mid)
  })

  it('throws a full shadow as ceramic, and as heavy glass a light one that still sits it on the desk but lays no veil inside its clear bowl; in the hand a light one', () => {
    expect(ashtrayShade('red')).toBe(1)
    expect(ashtrayShade('glass')).toBeGreaterThanOrEqual(0.15)
    expect(ashtrayShade('glass')).toBeLessThanOrEqual(0.25)
    expect(LIFTED_SHADE).toBeGreaterThanOrEqual(0.35)
    expect(LIFTED_SHADE).toBeLessThanOrEqual(0.45)
  })
})

describe('the glaze, painted', () => {
  const W = GLAZE_MAP.mid.around, H = GLAZE_MAP.mid.along
  const pixel = (bytes: Uint8Array, x: number, y: number): number[] => { const i = (y * W + x) * 4; return [bytes[i]!, bytes[i + 1]!, bytes[i + 2]!] }
  const rowOf = (band: keyof typeof ASHTRAY_BANDS, t: number): number => Math.min(H - 1, Math.floor((ASHTRAY_BANDS[band][0] + (ASHTRAY_BANDS[band][1] - ASHTRAY_BANDS[band][0]) * t) * H))
  const columnOf = (angle: number): number => Math.floor((((angle / (Math.PI * 2)) % 1) + 1) % 1 * W)
  const light = (c: number[]): number => 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!

  it('is opaque, and the same made and rests paint the same picture', () => {
    const one = paintGlaze('red', REST_ANGLES.two, W, H)
    expect(one.length).toBe(W * H * 4)
    for (let i = 3; i < one.length; i += 4) expect(one[i]).toBe(255)
    expect(Buffer.from(paintGlaze('red', REST_ANGLES.two, W, H)).equals(Buffer.from(one))).toBe(true)
  })

  it('glazes the rim in the house red, darker where the glaze pooled: at the bottom of each rest and at the inner lip', () => {
    const red = paintGlaze('red', REST_ANGLES.two, W, H)
    const flat = pixel(red, columnOf(0), rowOf('rim', 0.45))
    for (let k = 0; k < 3; k++) expect(Math.abs(flat[k]! - rgb(LOOK.nameRed)[k]!)).toBeLessThan(26)
    const inRest = pixel(red, columnOf(REST_ANGLES.two[0]!), rowOf('rim', 0.45))
    expect(light(inRest)).toBeLessThan(light(flat) - 4)
    const lip = pixel(red, columnOf(0), rowOf('rim', 0.97))
    expect(light(lip)).toBeLessThan(light(flat))
  })

  it('shades the bowl: under its lip and where the floor turns up darker than its lit middle, and never as bright as the cream glaze', () => {
    for (const made of ['red', 'cream'] as const) {
      const map = paintGlaze(made, REST_ANGLES.four, W, H)
      const middle = pixel(map, columnOf(0.3), H - 1)
      const underLip = pixel(map, columnOf(0.3), rowOf('well', 0.02))
      const turn = pixel(map, columnOf(0.3), rowOf('well', 0.27))
      expect(light(underLip)).toBeLessThan(light(middle))
      expect(light(turn)).toBeLessThan(light(middle))
      expect(light(middle)).toBeLessThanOrEqual(light(rgb(MATERIAL_TINT.ceramic.glaze)) + 0.5)
    }
  })
})

// ── its shapes ────────────────────────────────────────────────────────

describe('the ashtray\'s shapes', () => {
  it('keeps within the triangle budget at every tier, with four rests and a full bowl, and one press deeper with its row of choices', () => {
    for (const tier of TIERS) {
      for (const rests of ASHTRAY_RESTS) {
        for (const depth of [false, true]) {
          const count = ashtrayTriangles(rests, tier, 1, depth)
          expect(count, `${tier} ${rests} ${depth}`).toBeLessThanOrEqual(TRIANGLE_BUDGET)
          expect(count).toBeGreaterThan(1000)
        }
      }
    }
    expect(ashtrayTriangles('four', 'low', 1)).toBeLessThan(ashtrayTriangles('four', 'high', 1))
  })

  it('stands on a foot ring, its rim wide and flat at its full height, its bowl deep below it', () => {
    const { rings, starts } = ashtrayOutline(3)
    const lowest = Math.min(...rings.map(ring => ring.z))
    expect(lowest).toBe(0)
    // The middle of its underside is hollowed above the foot.
    expect(rings[0]!.r).toBe(0)
    expect(rings[0]!.z).toBeGreaterThan(0)
    const top = rings.slice(starts.rim, starts.well + 1).filter(ring => ring.z === ASHTRAY.height)
    expect(top.length).toBeGreaterThanOrEqual(2)
    expect(Math.max(...top.map(ring => ring.r)) - Math.min(...top.map(ring => ring.r))).toBeGreaterThan(0.6)
    expect(rings[rings.length - 1]).toEqual({ r: 0, z: ASHTRAY.floor })
    expect(ASHTRAY.height - ASHTRAY.floor).toBeGreaterThan(2)
    expect(Math.max(...rings.map(ring => ring.r))).toBe(ASHTRAY.radius)
  })

  it('cuts its rests straight across the rim, round-bottomed, wide enough for the stoutest cigar', () => {
    expect(REST.radius).toBeGreaterThan(GORDO_RADIUS)
    for (const angle of REST_ANGLES.two) {
      for (const r of [ASHTRAY.lip, ASHTRAY.rimIn, ASHTRAY.radius]) {
        // On its line, the channel's bottom.
        expect(restCut(r, angle, REST_ANGLES.two)).toBeCloseTo(ASHTRAY.height - REST.depth, 9)
        // Half a rest's width off its line (the same distance at every r: a
        // straight channel, not a wedge), higher; past its width, untouched.
        const half = Math.asin(REST.radius * 0.5 / r)
        expect(restCut(r, angle + half, REST_ANGLES.two)).toBeGreaterThan(ASHTRAY.height - REST.depth)
        expect(restCut(r, angle + half, REST_ANGLES.two)).toBeLessThan(ASHTRAY.height)
        expect(restCut(r, angle + Math.asin(Math.min(1, REST.radius * 1.05 / r)), REST_ANGLES.two)).toBe(ASHTRAY.height)
      }
    }
    // Between its rests, the rim stands whole.
    expect(restCut(7, 0, REST_ANGLES.two)).toBe(ASHTRAY.height)
    // The channel never reaches the floor, and nothing below its zone moves.
    expect(ASHTRAY.height - REST.depth).toBeGreaterThan(REST.zone)
    expect(cutHeight(7, REST.zone - 0.1, REST_ANGLES.two[0]!, REST_ANGLES.two)).toBe(REST.zone - 0.1)
  })

  it('gathers its columns across each rest, so the rest is drawn round at every tier', () => {
    for (const tier of TIERS) {
      const angles = columnAngles(REST_ANGLES.four, tier)
      for (let i = 1; i < angles.length; i++) expect(angles[i]!).toBeGreaterThan(angles[i - 1]!)
      for (const rest of REST_ANGLES.four) {
        const across = Math.asin(REST.radius / ASHTRAY.lip)
        const inside = angles.filter(angle => Math.abs(Math.atan2(Math.sin(angle - rest), Math.cos(angle - rest))) < across)
        expect(inside.length, `${tier}`).toBeGreaterThanOrEqual(6)
      }
    }
  })

  it('faces its surfaces out of the solid: the rim and floor up, the underside down, the wall outward, the bowl\'s wall inward', () => {
    const turned = turnAshtray(REST_ANGLES.two, 'mid')
    const sample = (arrays: { positions: Float32Array; normals: Float32Array }, test: (p: number[], n: number[]) => boolean): number => {
      let bad = 0
      for (let k = 0; k < arrays.positions.length; k += 3) {
        const p = [arrays.positions[k]!, arrays.positions[k + 1]!, arrays.positions[k + 2]!]
        const n = [arrays.normals[k]!, arrays.normals[k + 1]!, arrays.normals[k + 2]!]
        if (!test(p, n)) bad++
      }
      return bad
    }
    // On the rim's flat top, away from the rests: up.
    const awayFromRests = (p: number[]): boolean => {
      const r = Math.hypot(p[0]!, p[1]!), angle = Math.atan2(p[1]!, p[0]!)
      return REST_ANGLES.two.every(rest => Math.abs(r * Math.sin(Math.atan2(Math.sin(angle - rest), Math.cos(angle - rest)))) > REST.radius * 1.6
        || Math.cos(angle - rest) < 0)
    }
    expect(sample(turned.rim, (p, n) => !(Math.abs(p[2]! - ASHTRAY.height) < 1e-6 && awayFromRests(p)) || n[2]! > 0.95)).toBe(0)
    // The outside wall: out from the middle.
    expect(sample(turned.body, (p, n) => {
      const r = Math.hypot(p[0]!, p[1]!)
      return !(r > 7.85 && p[2]! > 0.6 && p[2]! < REST.zone) || (n[0]! * p[0]! + n[1]! * p[1]!) / r > 0.9
    })).toBe(0)
    // The underside's hollow: down.
    expect(sample(turned.foot, (p, n) => !(Math.hypot(p[0]!, p[1]!) < 6 && p[2]! < 0.3) || n[2]! < -0.95)).toBe(0)
    // The floor: up; the bowl's wall: toward the middle.
    expect(sample(turned.well, (p, n) => !(Math.hypot(p[0]!, p[1]!) < 3) || n[2]! > 0.9)).toBe(0)
    expect(sample(turned.well, (p, n) => {
      const r = Math.hypot(p[0]!, p[1]!)
      return !(r > 5.4 && p[2]! < REST.zone) || (n[0]! * p[0]! + n[1]! * p[1]!) / r < -0.3
    })).toBe(0)
  })

  it('lays a cigar in a rest with its head out over the rim and its lit foot over the bowl, lying in the channel', () => {
    for (const rests of ASHTRAY_RESTS) {
      for (const rest of ashtrayRests(rests)) {
        const laid = cigarInRest(rest, ROBUSTO)!
        expect(laid).not.toBeNull()
        const out = rest.toward + Math.PI
        const along = (x: number, y: number): number => x * Math.cos(out) + y * Math.sin(out)
        const middle = along(laid.x, laid.y)
        const foot = middle - ROBUSTO.length / 2, head = middle + ROBUSTO.length / 2
        expect(foot).toBeCloseTo(ASHTRAY.lip - FOOT_OVER, 9)
        expect(foot).toBeLessThan(ASHTRAY.lip)
        expect(foot).toBeGreaterThan(0)
        expect(head).toBeGreaterThan(ASHTRAY.radius)
        // Straight along the rest's line, its foot (its own +x) toward the middle.
        expect(Math.abs(laid.x * Math.sin(out) - laid.y * Math.cos(out))).toBeLessThan(1e-9)
        expect(Math.cos(laid.turn - rest.toward)).toBeCloseTo(1, 9)
        // Resting on the channel's bottom.
        expect(laid.z).toBeCloseTo(ASHTRAY.height - REST.depth + ROBUSTO.radius, 9)
      }
    }
    expect(cigarInRest(ashtrayRests('two')[0]!, { length: 15, radius: GORDO_RADIUS })).not.toBeNull()
    expect(cigarInRest(ashtrayRests('two')[0]!, { length: 15, radius: REST.radius * 1.1 })).toBeNull()
  })

  it('lays the ash in the bowl: none clean, more pieces and a wider bed with more, all on the floor and inside it', () => {
    expect(ashPieces(0)).toBe(0)
    expect(ashBed(0)).toBe(0)
    expect(ashLaid(0)).toEqual([])
    expect(ashPieces(0.05)).toBe(1)
    expect(ashPieces(1)).toBe(ASH.pieces)
    for (let a = 0.1; a <= 1; a += 0.1) {
      expect(ashPieces(a)).toBeGreaterThanOrEqual(ashPieces(a - 0.1))
      expect(ashBed(a)).toBeGreaterThan(ashBed(a - 0.1))
      expect(ashBed(a)).toBeLessThanOrEqual(ASHTRAY.floorOut)
      for (const piece of ashLaid(a)) {
        const r = Math.hypot(piece.x, piece.y)
        expect(r + piece.length / 2).toBeLessThan(ASHTRAY.lip - 0.5)
        const high = piece.radius * ASH.squash
        expect(piece.z - high).toBeGreaterThan(floorAt(r) - high * 0.35)
        expect(piece.z + high).toBeLessThan(ASHTRAY.height)
      }
    }
    // The same ash is laid the same way every time, and more ash only adds pieces.
    expect(ashLaid(0.6)).toEqual(ashLaid(0.6))
    const some = ashLaid(0.4), more = ashLaid(1)
    for (const [k, piece] of some.entries()) expect([piece.x, piece.y, piece.turn, piece.length]).toEqual([more[k]!.x, more[k]!.y, more[k]!.turn, more[k]!.length])
    // The first piece lies under the first rest's foot.
    const first = ashLaid(0.4)[0]!
    const rest = REST_ANGLES.two[0]!
    expect(Math.cos(Math.atan2(first.y, first.x) - rest)).toBeGreaterThan(0.9)
  })

  it('lays long, slim, slumped lengths of ash, never barrels, each sunk a third of its height, none lying over another', () => {
    const full = ashLaid(1)
    for (const piece of full) {
      expect(piece.length).toBeGreaterThanOrEqual(ASH_PIECE.shortest - 1e-9)
      expect(piece.length).toBeLessThanOrEqual(ASH_PIECE.longest + 1e-9)
      // Well over twice as long as it is wide, and lower than it is wide:
      // a length of ash lying slumped, never a barrel.
      expect(piece.length).toBeGreaterThan(piece.radius * 2 * 2.2)
      expect(ASH.squash).toBeLessThan(0.8)
      expect(piece.radius).toBeGreaterThanOrEqual(ASH_PIECE.thinnest - 1e-9)
      expect(piece.radius).toBeLessThanOrEqual(ASH_PIECE.thickest + 1e-9)
      const r = Math.hypot(piece.x, piece.y)
      const bed = r < ashBed(1) ? ASH.mound * (1 - (r / ashBed(1)) ** 2) : 0
      expect(piece.z - floorAt(r) - bed).toBeCloseTo(piece.radius * ASH.squash * (1 - ASH.sink), 9)
      // Both its ends on the floor, clear of the bowl's wall.
      for (const end of [-1, 1]) {
        const x = piece.x + end * Math.cos(piece.turn) * piece.length / 2, y = piece.y + end * Math.sin(piece.turn) * piece.length / 2
        expect(Math.hypot(x, y)).toBeLessThan(ASHTRAY.floorOut + 0.3)
      }
    }
    for (let i = 0; i < full.length; i++) for (let j = i + 1; j < full.length; j++) {
      const a = full[i]!, b = full[j]!
      const samples = Array.from({ length: 21 }, (_, k) => -0.5 + k / 20)
      const closest = Math.min(...samples.map(t => nearPiece(a.x + Math.cos(a.turn) * a.length * t, a.y + Math.sin(a.turn) * a.length * t, b)))
      expect(closest, `${i} and ${j}`).toBeGreaterThan((a.radius + b.radius) * 0.95)
    }
  })

  it('lays the loose ash as a low dusting over the floor, in soft drifts, with no pole at its middle', () => {
    const bed = ashBedArrays(1, 40)!
    const radius = ashBed(1)
    let highest = 0
    for (let k = 0; k < bed.positions.length; k += 3) {
      const x = bed.positions[k]!, y = bed.positions[k + 1]!, z = bed.positions[k + 2]!
      const over = z - floorAt(Math.hypot(x, y))
      expect(over).toBeGreaterThan(0)
      highest = Math.max(highest, over)
      // Its normals lean up out of it.
      expect(bed.normals[k + 2]!).toBeGreaterThan(0.5)
      // Its picture lies flat over it, inside the picture: `bedPoint` reads it back.
      const u = bed.uvs[(k / 3) * 2]!, v = bed.uvs[(k / 3) * 2 + 1]!
      expect(u).toBeGreaterThanOrEqual(0); expect(u).toBeLessThanOrEqual(1)
      expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1)
      const back = bedPoint(u, v, radius)
      expect(back.x).toBeCloseTo(x, 4)
      expect(back.y).toBeCloseTo(y, 4)
    }
    // A dusting, never a heap.
    expect(highest).toBeLessThan(0.25)
    // Facing up.
    const a = new Float32Array(3), b = new Float32Array(3)
    for (let t = 0; t < bed.indices.length; t += 3) {
      const [i, j, k] = [bed.indices[t]!, bed.indices[t + 1]!, bed.indices[t + 2]!]
      for (let c = 0; c < 2; c++) { a[c] = bed.positions[j * 3 + c]! - bed.positions[i * 3 + c]!; b[c] = bed.positions[k * 3 + c]! - bed.positions[i * 3 + c]! }
      expect(a[0]! * b[1]! - a[1]! * b[0]!).toBeGreaterThan(0)
    }
  })

  it('takes one room whatever it holds, centred on its node', () => {
    expect(ASHTRAY_EXTENT.x).toBeGreaterThan(ASHTRAY.radius * 2)
    expect(ASHTRAY_EXTENT.y).toBeGreaterThan(ASHTRAY.radius * 2)
    expect(ASHTRAY_EXTENT.z).toBeGreaterThan(ASHTRAY.height + ASHTRAY_HOLD.carried / 2)
    expect(ASHTRAY_DROP).toBe(ASHTRAY.height / 2)
  })

  it('one press deeper, lays a thing for each choice in a row in front of it, inside a room centred on it and the row together', () => {
    const row = ashtraySamples()
    expect(row.map(one => `${one.field}:${one.option}`)).toEqual([
      ...ASHTRAY_MADE.map(made => `made:${made}`), ...ASHTRAY_RESTS.map(rests => `rests:${rests}`),
    ])
    const tokenR = 1.25, littleR = ASHTRAY.radius * 0.2
    for (const [k, one] of row.entries()) {
      const r = one.field === 'made' ? tokenR : littleR
      // In front of the ashtray, clear of it, and none over the next.
      expect(one.y + r).toBeLessThan(-ASHTRAY.radius)
      expect(Math.abs(one.x) + r).toBeLessThanOrEqual(DEPTH_EXTENT.x / 2)
      expect(one.y - r + DEPTH_SHIFT).toBeGreaterThanOrEqual(-DEPTH_EXTENT.y / 2)
      const next = row[k + 1]
      if (next) expect(next.x - one.x).toBeGreaterThan(r + (next.field === 'made' ? tokenR : littleR))
    }
    expect(ASHTRAY.radius + DEPTH_SHIFT).toBeLessThanOrEqual(DEPTH_EXTENT.y / 2)
    expect(DEPTH_EXTENT.y).toBeGreaterThan(ASHTRAY_EXTENT.y)
  })

  it('lays the glass\'s streak of light where no rest is cut, whichever rests it has', () => {
    for (const rests of ASHTRAY_RESTS) {
      for (let k = 0; k <= 10; k++) {
        const angle = GLASS_STREAK.from + ((GLASS_STREAK.to - GLASS_STREAK.from) * k) / 10
        expect(restCut(GLASS_STREAK.r, angle, REST_ANGLES[rests])).toBe(ASHTRAY.height)
      }
    }
  })

  it('rocks once and settles, and does not rock at all with no time to', () => {
    expect(rockAt(0, 0.35, 0.05)).toBe(0)
    expect(rockAt(0.35, 0.35, 0.05)).toBe(0)
    expect(rockAt(0.15, 0.35, 0.05)).toBeGreaterThan(0)
    expect(rockAt(0.1, 0, 0.05)).toBe(0)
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
class Made {
  destroyed = 0
  label = ''
  alpha: number
  constructor(readonly options: Record<string, unknown> = {}) {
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

type SceneField = 'anchor' | 'level' | 'tier' | 'calm' | 'look'

function standInScene(over: Partial<Record<SceneField, unknown>> = {}) {
  const listeners = new Set<() => void>()
  const fields: Record<string, unknown> = { anchor: 'prop', level: 0, tier: 'low', calm: false, look: LOOK, ...over }
  const keep = vi.fn((_props: Readonly<Record<string, DecorValue>>) => undefined)
  // The entry in progress: what it holds under each word, and who hears it change.
  const held = new Map<string, DecorValue[]>()
  const hearing = new Set<(word: string) => void>()
  const draft = {
    read: (word: string) => held.get(word) ?? [],
    add: () => undefined,
    remove: () => undefined,
    set: (word: string, values: readonly DecorValue[]) => { held.set(word, [...values]); for (const listener of [...hearing]) listener(word) },
    watch: (listener: (word: string) => void) => { hearing.add(listener); return () => { hearing.delete(listener) } },
  }
  const scene = {
    version: 4,
    word: 'ashtray',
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
    draft,
    keep,
    resource: async () => null,
    watch: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
  } as unknown as DecorScene
  return {
    scene,
    keep,
    listeners,
    draft,
    hearing,
    change(next: Partial<Record<SceneField, unknown>>) { Object.assign(fields, next); for (const listener of [...listeners]) listener() },
  }
}

const makeWith = (scene?: DecorScene, props?: Partial<AshtrayProps>, context: DecorContext = lent): AshtrayInstance =>
  makeAshtray(scene ? { ...context, scene } : context, { ...decorDefaults(ASHTRAY_SCHEMA), ...props })

const meshesOf = (node: unknown): Mesh3D[] => {
  const out: Mesh3D[] = []
  const walk = (at: Node3D): void => { if (at instanceof Mesh3D) out.push(at); for (const child of at.children) walk(child) }
  walk(node as Node3D)
  return out
}
const partOf = (made: AshtrayInstance, part: string): Mesh3D =>
  meshesOf(made.node).find(mesh => mesh.label === `${ASHTRAY_PART_LABEL}${part}`)!
const press = (made: AshtrayInstance, part: unknown): unknown => made.tap!(part as P.Container3D)
/** What it draws, the node it was made into, and what is held off the desk. */
const deskOf = (made: AshtrayInstance): Node3D => (made.node as unknown as Node3D).children[0]!
const heldOf = (made: AshtrayInstance): Node3D => deskOf(made).children.find(child => child.label === 'journal:ashtray:held')!
/** The ash meshes that show: in a visible group, not shrunk away. */
const ashShowing = (made: AshtrayInstance): number => {
  const bowl = heldOf(made).children.find(child => child.label === 'journal:ashtray:bowl')!
  return bowl.children.filter(group => group.visible && group.scale.x > 0.01).reduce((sum, group) => sum + meshesOf(group).length, 0)
}

/** The things in the row one press deeper, by what each makes it. */
const choicesOf = (made: AshtrayInstance): Map<string, Node3D> => {
  const out = new Map<string, Node3D>()
  const walk = (at: Node3D): void => {
    if (at.label.startsWith(ASHTRAY_CHOICE_LABEL) && !(at instanceof Mesh3D)) out.set(at.label.slice(ASHTRAY_CHOICE_LABEL.length), at)
    for (const child of at.children) walk(child)
  }
  walk(made.node as unknown as Node3D)
  return out
}
/** How high a thing in the row stands now. */
const raisedOf = (choice: Node3D): number => choice.children[0]!.position.z
const actKeys = (made: AshtrayInstance): string[] => made.acts!.map(act => act.key)
const actOf = (made: AshtrayInstance, key: string) => made.acts!.find(act => act.key === key)!

describe('the ashtray, made', () => {
  beforeEach(() => {
    madeThings = []
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => null) as never)
  })
  afterEach(() => { vi.restoreAllMocks() })

  it('is made, stepped, set to every fixture and back, handled, and let go twice, when lent the libraries', () => {
    expect(conformDecor(ashtrayDecor, ashtrayFixtures, { context: lent })).toEqual([])
    expect(conformDecor(ashtrayDecor, ashtrayFixtures, { context: { ...lent, scene: standInScene().scene } })).toEqual([])
    expect(conformDecor(ashtrayDecor, ashtrayFixtures, { context: { ...fullRoad, scene: standInScene({ tier: 'high', anchor: 'shelf' }).scene } })).toEqual([])
    expect(conformDecor(ashtrayDecor, ashtrayFixtures, { context: { ...lent, scene: standInScene({ level: 1 }).scene } })).toEqual([])
  }, 120_000)

  it('draws its foot, its side, its rim and its bowl as parts a press can tell apart, and the ash it holds', () => {
    const made = makeWith(standInScene().scene, { ash: 1, rests: 'four' })
    for (const part of ['body', 'rim', 'well']) expect(partOf(made, part), part).toBeTruthy()
    // The foot is pressed as its side.
    expect(meshesOf(heldOf(made)).filter(mesh => mesh.label === `${ASHTRAY_PART_LABEL}body`).length).toBe(2)
    expect(ashShowing(made)).toBe(ASH.pieces + 1)
    const clean = makeWith(standInScene().scene)
    expect(ashShowing(clean)).toBe(0)
    made.dispose()
    clean.dispose()
  })

  it('glazes all of it with one painted glaze and lays a gilt line round its rim; glass has its darker foot and its streak of light instead', () => {
    const red = makeWith(standInScene({ tier: 'high' }).scene)
    const glazed = partOf(red, 'body').material as Made
    expect(glazed.options['baseColorTexture']).toBeTruthy()
    expect(partOf(red, 'rim').material).toBe(glazed)
    expect(partOf(red, 'well').material).toBe(glazed)
    const rimMeshes = meshesOf(heldOf(red)).filter(mesh => mesh.label === `${ASHTRAY_PART_LABEL}rim`)
    expect(rimMeshes.map(mesh => String((mesh.material as Made).options['label']))).toEqual(['journal:ashtray:glaze:plain', 'journal:ashtray:gilt:plain'])
    const glass = makeWith(standInScene({ tier: 'high' }).scene, { made: 'glass' })
    const labels = meshesOf(heldOf(glass)).map(mesh => String((mesh.material as Made).options['label']))
    expect(labels).toContain('journal:ashtray:glass:plain')
    expect(labels).toContain('journal:ashtray:glass:foot:plain')
    expect(labels).toContain('journal:ashtray:glass:streak')
    expect(labels.some(label => label.includes('gilt'))).toBe(false)
    const face = (label: string): number => (meshesOf(heldOf(glass)).find(mesh => (mesh.material as Made).options['label'] === label)!.material as Made).alpha
    // The bowl clearer than the thick foot, so the desk shows through it.
    expect(face('journal:ashtray:glass:plain')).toBeLessThan(face('journal:ashtray:glass:foot:plain'))
    expect(face('journal:ashtray:glass:plain')).toBeLessThanOrEqual(0.05)
    red.dispose()
    glass.dispose()
  })

  it('in the room, a press empties it when it holds ash and tips it, keeping nothing on the tile; its acts are only that', () => {
    const { scene, keep } = standInScene()
    const made = makeWith(scene, { ash: 0.6 })
    made.update(0.016, 1)
    expect(actKeys(made)).toEqual([ASHTRAY_KEYS.empty])
    expect(made.acts![0]!.ready!()).toBe(true)
    expect(press(made, partOf(made, 'rim'))).toBeUndefined()
    expect(keep).not.toHaveBeenCalled()
    expect(made.showing.ash).toBe(0)
    // It tips out, then settles; the ash shrinks away and is gone.
    made.update(0.016, 1.1)
    expect(heldOf(made).rotation.y).not.toBe(0)
    made.update(0.016, 3)
    expect(heldOf(made).rotation.y).toBe(0)
    expect(ashShowing(made)).toBe(0)
    expect(made.acts![0]!.ready!()).toBe(false)
    made.dispose()
  })

  it('in the room, a press on a clean one rocks it once, heavy, and keeps nothing', () => {
    const { scene, keep } = standInScene()
    const made = makeWith(scene)
    made.update(0.016, 1)
    press(made, partOf(made, 'body'))
    made.update(0.016, 1.15)
    expect(heldOf(made).rotation.y).toBeGreaterThan(0)
    expect(heldOf(made).rotation.y).toBeLessThanOrEqual(ASHTRAY_HOLD.rock)
    made.update(0.016, 2)
    expect(heldOf(made).rotation.y).toBe(0)
    expect(keep).not.toHaveBeenCalled()
    expect(made.empty()).toBe(false)
    made.dispose()
  })

  it('one press deeper, a press on its side or its rim steps to the next, each kept on its tile', () => {
    const { scene, keep } = standInScene({ level: 1 })
    const made = makeWith(scene)
    press(made, partOf(made, 'body'))
    expect(keep).toHaveBeenLastCalledWith({ made: 'cream' })
    press(made, partOf(made, 'body'))
    expect(keep).toHaveBeenLastCalledWith({ made: 'glass' })
    press(made, partOf(made, 'body'))
    expect(keep).toHaveBeenLastCalledWith({ made: 'red' })
    press(made, partOf(made, 'rim'))
    expect(keep).toHaveBeenLastCalledWith({ rests: 'four' })
    expect(made.rests.length).toBe(4)
    // Its parts are listed with their words, there and only there.
    expect(made.parts.map(part => [part.field, part.key])).toEqual([
      ['made', ashtrayChangeKey('made')], ['rests', ashtrayChangeKey('rests')],
    ])
    expect(made.parts[0]!.part).toBe(partOf(made, 'body'))
    expect(made.parts[1]!.part).toBe(partOf(made, 'rim'))
    const room = makeWith(standInScene().scene)
    expect(room.parts).toEqual([])
    made.dispose()
    room.dispose()
  })

  it('one press deeper, does each change by a named act, so the keys and a finger can do what a pointer does', () => {
    const { scene, keep } = standInScene({ level: 1 })
    const made = makeWith(scene, { ash: 0.4 })
    expect(actKeys(made)).toEqual([ASHTRAY_KEYS.empty, ashtrayChangeKey('made'), ashtrayChangeKey('rests')])
    for (const act of made.acts!) {
      expect(typeof act.label).toBe('string')
      expect(act.label).toBe(ashtrayEnglish(act.key))
      expect(act.ready!()).toBe(true)
    }
    expect(actOf(made, ashtrayChangeKey('made')).run()).toBeUndefined()
    expect(keep).toHaveBeenLastCalledWith({ made: 'cream' })
    expect(made.showing.made).toBe('cream')
    actOf(made, ashtrayChangeKey('rests')).run()
    expect(keep).toHaveBeenLastCalledWith({ rests: 'four' })
    expect(made.showing.rests).toBe('four')
    // Each keeps only its own field; the ash is never kept.
    expect(keep.mock.calls.map(([kept]) => Object.keys(kept))).toEqual([['made'], ['rests']])
    actOf(made, ASHTRAY_KEYS.empty).run()
    expect(made.showing.ash).toBe(0)
    expect(keep).toHaveBeenCalledTimes(2)
    // Back in the room the changes are not offered, and a list read before
    // says they can no longer be done.
    const before = made.acts!
    const stand = standInScene({ level: 1 })
    const deep = makeWith(stand.scene)
    const deepActs = deep.acts!
    stand.change({ level: 0 })
    expect(actKeys(deep)).toEqual([ASHTRAY_KEYS.empty])
    expect(deepActs.find(act => act.key === ashtrayChangeKey('made'))!.ready!()).toBe(false)
    expect(before.length).toBe(3)
    made.dispose()
    expect(made.acts).toEqual([])
    deep.dispose()
  })

  it('one press deeper, lays what it can be in front of it, the one it is raised, and a press on one makes it that', () => {
    const { scene, keep } = standInScene({ level: 1 })
    const made = makeWith(scene)
    expect(made.extent).toEqual(DEPTH_EXTENT)
    expect(deskOf(made).position.y).toBeCloseTo(DEPTH_SHIFT, 9)
    made.update(0.016, 1)
    const row = choicesOf(made)
    expect([...row.keys()]).toEqual(['made:red', 'made:cream', 'made:glass', 'rests:two', 'rests:four'])
    expect(raisedOf(row.get('made:red')!)).toBeCloseTo(ASHTRAY_HOLD.chosen, 9)
    expect(raisedOf(row.get('rests:two')!)).toBeCloseTo(ASHTRAY_HOLD.chosen, 9)
    expect(raisedOf(row.get('made:glass')!)).toBe(0)
    // Pressed on any mesh of it, the glass token makes it glass and keeps that.
    press(made, meshesOf(row.get('made:glass'))[0])
    expect(keep).toHaveBeenLastCalledWith({ made: 'glass' })
    expect(made.showing.made).toBe('glass')
    // The glass rises and the red settles, over the settle time.
    made.update(0.016, 1.05)
    const now = choicesOf(made)
    expect(raisedOf(now.get('made:glass')!)).toBeGreaterThan(0)
    expect(raisedOf(now.get('made:glass')!)).toBeLessThan(ASHTRAY_HOLD.chosen)
    made.update(0.016, 3)
    expect(raisedOf(choicesOf(made).get('made:glass')!)).toBeCloseTo(ASHTRAY_HOLD.chosen, 9)
    expect(raisedOf(choicesOf(made).get('made:red')!)).toBeCloseTo(0, 9)
    // A little ashtray with four rests makes it four.
    press(made, meshesOf(choicesOf(made).get('rests:four'))[2])
    expect(keep).toHaveBeenLastCalledWith({ rests: 'four' })
    // Pressing the one it already is changes and keeps nothing.
    const calls = keep.mock.calls.length
    press(made, meshesOf(choicesOf(made).get('rests:four'))[0])
    expect(keep.mock.calls.length).toBe(calls)
    // Its rests are said where it stands, moved up with it.
    for (const rest of made.rests) expect(Math.hypot(rest.at.x, rest.at.y - DEPTH_SHIFT)).toBeCloseTo((ASHTRAY.radius + ASHTRAY.lip) / 2, 9)
    const laid = cigarInRest(made.rests[0]!, ROBUSTO)!
    const out = made.rests[0]!.toward + Math.PI
    expect((laid.x) * Math.cos(out) + (laid.y - DEPTH_SHIFT) * Math.sin(out) - ROBUSTO.length / 2).toBeCloseTo(ASHTRAY.lip - FOOT_OVER, 9)
    // In the room there is no row, and it takes its own room.
    const room = makeWith(standInScene().scene)
    expect(choicesOf(room).size).toBe(0)
    expect(room.extent).toEqual(ASHTRAY_EXTENT)
    made.dispose()
    room.dispose()
  })

  it('with less motion asked for, the row\'s chosen thing is raised at once', () => {
    const made = makeWith(standInScene({ level: 1, calm: true }).scene)
    press(made, meshesOf(choicesOf(made).get('made:cream'))[0])
    expect(raisedOf(choicesOf(made).get('made:cream')!)).toBeCloseTo(ASHTRAY_HOLD.chosen, 9)
    expect(raisedOf(choicesOf(made).get('made:red')!)).toBe(0)
    made.dispose()
  })

  it('one press deeper, a press in its bowl empties it', () => {
    const { scene, keep } = standInScene({ level: 1 })
    const made = makeWith(scene, { ash: 0.5 })
    press(made, partOf(made, 'well'))
    expect(made.showing.ash).toBe(0)
    expect(keep).not.toHaveBeenCalled()
    made.dispose()
  })

  it('takes ash knocked into it, never fuller than full, and keeps none of it on the tile', () => {
    const { scene, keep } = standInScene()
    const made = makeWith(scene)
    expect(made.fallen(0.3)).toBeCloseTo(0.3, 9)
    made.update(0.016, 2)
    expect(ashShowing(made)).toBeGreaterThan(0)
    expect(made.fallen(0.9)).toBe(1)
    expect(made.fallen(0.5)).toBe(1)
    expect(made.fallen(-1)).toBe(1)
    expect(made.fallen(Number.NaN)).toBe(1)
    expect(keep).not.toHaveBeenCalled()
    made.dispose()
  })

  it('shows the ash of the entry\'s burn time, more as the minutes grow, less for another entry, and starts clean with none', () => {
    expect(minutesHeld(undefined)).toBe(0)
    expect(minutesHeld([30, 'x', 0, 1441, 2.5])).toBe(30)
    expect(minutesHeld([30, 90])).toBe(90)
    expect(ashOfMinutes(0)).toBe(0)
    expect(ashOfMinutes(60)).toBeCloseTo(60 * ASH_PER_MINUTE, 9)
    expect(ashOfMinutes(10_000)).toBe(1)
    // A new entry, nothing smoked: a clean bowl, whatever the last smoke left.
    const fresh = standInScene()
    const clean = makeWith(fresh.scene)
    expect(clean.showing.ash).toBe(0)
    // The entry holds a burn time: that much ash lies there when it is made.
    const stand = standInScene()
    stand.draft.set(ASHTRAY_MINUTES_WORD, [75])
    const made = makeWith(stand.scene)
    expect(made.showing.ash).toBeCloseTo(ashOfMinutes(75), 9)
    made.update(0.016, 2)
    expect(ashShowing(made)).toBeGreaterThan(0)
    // The minutes grow: more falls in, on what is there.
    stand.draft.set(ASHTRAY_MINUTES_WORD, [105])
    expect(made.showing.ash).toBeCloseTo(ashOfMinutes(105), 9)
    // Emptied, then smoked on: only the new ash.
    made.empty()
    stand.draft.set(ASHTRAY_MINUTES_WORD, [120])
    expect(made.showing.ash).toBeCloseTo(ashOfMinutes(15), 9)
    // Another word changing changes nothing.
    stand.draft.set('flavour', ['cedar'])
    expect(made.showing.ash).toBeCloseTo(ashOfMinutes(15), 9)
    // The burn time taken back: less, never below none.
    stand.draft.set(ASHTRAY_MINUTES_WORD, [])
    expect(made.showing.ash).toBe(0)
    expect(stand.keep).not.toHaveBeenCalled()
    made.dispose()
    clean.dispose()
    // Let go, it stops listening to the entry.
    expect(stand.hearing.size).toBe(0)
  })

  it('says what it shows after every change, so a frame making it again makes it as it stands', () => {
    const { scene } = standInScene({ level: 1 })
    const made = makeWith(scene)
    expect(made.showing).toEqual({ made: 'red', rests: 'two', ash: 0 })
    made.fallen(0.3)
    expect(made.showing).toEqual({ made: 'red', rests: 'two', ash: 0.3 })
    press(made, partOf(made, 'body'))
    expect(made.showing).toEqual({ made: 'cream', rests: 'two', ash: 0.3 })
    made.empty()
    press(made, partOf(made, 'rim'))
    expect(made.showing).toEqual({ made: 'cream', rests: 'four', ash: 0 })
    // What it says is a copy: changing it changes nothing.
    ;(made.showing as { made: string }).made = 'glass'
    expect(made.showing.made).toBe('cream')
    // Made again from what it shows (a still, a context got back), it is the same.
    const again = makeWith(standInScene({ level: 1 }).scene, made.showing)
    expect(again.showing).toEqual(made.showing)
    expect(again.rests.length).toBe(4)
    expect((partOf(again, 'body').material as Made).options['label']).toBe((partOf(made, 'body').material as Made).options['label'])
    made.dispose()
    again.dispose()
  })

  it('ignores a value its field refuses, and changes only the fields given', () => {
    const made = makeWith(standInScene().scene, { made: 'cream', ash: 0.4 })
    made.set({ made: 'gold' as never, ash: 7 as never })
    expect(made.showing).toEqual({ made: 'cream', rests: 'two', ash: 0.4 })
    made.set({ rests: 'four' })
    expect(made.showing).toEqual({ made: 'cream', rests: 'four', ash: 0.4 })
    expect(made.rests.length).toBe(4)
    made.update(0.016, 3)
    expect(ashShowing(made)).toBe(ashPieces(0.4) + 1)
    made.set({ made: 'stone' as never })
    expect(made.showing.made).toBe('cream')
    made.dispose()
  })

  it('lifts a hair under the pointer, and in the hand is raised and tipped, its shadow letting go, lighter, and falling away from the key', () => {
    const made = makeWith(standInScene().scene)
    const shadows = deskOf(made).children.filter(child => child.label !== 'journal:ashtray:held' && child.label !== ASHTRAY_REST_SHADOWS)
    expect(shadows.length).toBe(2)
    const [rest, up] = shadows as [Node3D, Node3D]
    const strongest = (shadow: Node3D): number => Math.max(...meshesOf(shadow).map(mesh => Number((mesh.material as Made).options['alpha'])))
    expect(strongest(up)).toBeLessThan(strongest(rest) * 0.6)
    made.update(0.016, 1)
    expect(rest.visible).toBe(true)
    expect(up.visible).toBe(false)
    made.hovered(true)
    made.update(0.016, 3)
    expect(made.posture).toBe('hovered')
    expect(heldOf(made).position.z).toBeCloseTo(ASHTRAY_HOLD.hover, 9)
    made.carried(true)
    made.update(0.016, 5)
    expect(made.posture).toBe('carried')
    expect(heldOf(made).position.z).toBeCloseTo(ASHTRAY_HOLD.carried, 9)
    expect(heldOf(made).rotation.x).toBeCloseTo(-ASHTRAY_HOLD.tilt, 9)
    expect(rest.visible).toBe(false)
    expect(up.visible).toBe(true)
    const away = shadowFall(KEY_FROM, ASHTRAY_HOLD.carried)
    expect(up.position.x).toBeCloseTo(away.x, 9)
    expect(up.position.y).toBeCloseTo(away.y, 9)
    // The key is upper left: the shadow falls right and down.
    expect(up.position.x).toBeGreaterThan(0)
    expect(up.position.y).toBeLessThan(0)
    // A pointer leaving does not drop what is carried.
    made.hovered(false)
    expect(made.posture).toBe('carried')
    made.carried(false)
    made.update(0.016, 7)
    expect(made.posture).toBe('rest')
    expect(heldOf(made).position.z).toBe(0)
    expect(rest.visible).toBe(true)
    made.dispose()
  })

  it('with less motion asked for, every move arrives at once and nothing rocks', () => {
    const { scene } = standInScene({ calm: true })
    const made = makeWith(scene, { ash: 0.6 })
    made.update(0.016, 1)
    made.carried(true)
    expect(heldOf(made).position.z).toBeCloseTo(ASHTRAY_HOLD.carried, 9)
    made.carried(false)
    press(made, partOf(made, 'rim'))
    expect(heldOf(made).rotation.y).toBe(0)
    expect(ashShowing(made)).toBe(0)
    made.fallen(0.4)
    expect(ashShowing(made)).toBeGreaterThan(0)
    made.dispose()
  })

  it('says where its rests are in its node\'s frame, for a frame laying a cigar in one', () => {
    const made = makeWith(standInScene().scene, { rests: 'four' })
    expect(made.rests.length).toBe(4)
    for (const rest of made.rests) {
      expect(rest.at.z).toBeCloseTo(ASHTRAY.height - REST.depth - ASHTRAY_DROP, 9)
      expect(cigarInRest(rest, ROBUSTO)!.z).toBeCloseTo(rest.at.z + ROBUSTO.radius, 9)
    }
    made.dispose()
  })

  it('is made again when its tier, its look or how deep it is shown changes, and keeps its house red in the evening', () => {
    const stand = standInScene()
    const made = makeWith(stand.scene)
    const before = partOf(made, 'body')
    stand.change({ anchor: 'shelf' })
    expect(partOf(made, 'body')).toBe(before)
    stand.change({ tier: 'mid' })
    expect(partOf(made, 'body')).not.toBe(before)
    const midBody = partOf(made, 'body')
    stand.change({ look: lookWith(EVENING_LOOK) })
    expect(partOf(made, 'body')).not.toBe(midBody)
    // The same painted glaze: the house red, not the evening's coral.
    const texture = (partOf(made, 'body').material as Made).options['baseColorTexture'] as Texture
    const bytes = ((texture.options.source as BufferImageSource).options['resource']) as Uint8Array
    expect(Buffer.from(bytes).equals(Buffer.from(paintGlaze('red', REST_ANGLES.two, GLAZE_MAP.mid.around, GLAZE_MAP.mid.along)))).toBe(true)
    stand.change({ level: 1 })
    expect(choicesOf(made).size).toBe(5)
    expect(made.extent).toEqual(DEPTH_EXTENT)
    made.dispose()
    expect(stand.listeners.size).toBe(0)
  })

  it('glazes by the full road where the device can, and the plain one where not', () => {
    const plain = makeWith(standInScene({ tier: 'high' }).scene)
    expect((partOf(plain, 'body').material as Made).options['label']).toBe('journal:ashtray:glaze:plain')
    const full = makeWith(standInScene({ tier: 'high' }).scene, {}, fullRoad)
    expect((partOf(full, 'body').material as Made).options['label']).toBe('journal:ashtray:glaze:full')
    const low = makeWith(standInScene({ tier: 'low' }).scene, {}, fullRoad)
    expect((partOf(low, 'body').material as Made).options['label']).toBe('journal:ashtray:glaze:plain')
    for (const made of [plain, full, low]) made.dispose()
  })

  it('lets go of everything it made, once, however often it is told to', () => {
    const made = makeWith(standInScene({ level: 1 }).scene, { ash: 0.8 })
    press(made, partOf(made, 'body'))
    press(made, partOf(made, 'rim'))
    press(made, meshesOf(choicesOf(made).get('made:glass'))[0])
    made.fallen(0.1)
    press(made, partOf(made, 'well'))
    const node = made.node as unknown as Node3D
    made.dispose()
    made.dispose()
    expect(node.destroyed).toBe(1)
    expect(madeThings.filter(thing => thing.destroyed === 0)).toEqual([])
    // Gone, it does nothing.
    expect(press(made, partOf(made, 'body'))).toBeUndefined()
    made.update(0.016, 5)
    made.carried(true)
    expect(made.posture).toBe('rest')
    expect(made.fallen(0.5)).toBe(0)
    expect(made.empty()).toBe(false)
  }, 60_000)
})

// ── its words ─────────────────────────────────────────────────────────

// ── its rests, as seats (W3-R11) ──────────────────────────────────────

describe('its rests, as seats that hold the real cigar', () => {
  /** A cigar's box as the cigar takes it (artifacts/cigar `cigarExtent`),
   *  from the form's numbers: its length, a little over lit, and its gauge
   *  with the same room across lit or whole. */
  const boxOf = (vitola: CigarVitola, lit: boolean, length = cigarLength(vitola)) => ({
    x: length + (lit ? 2 * CIGAR_BOX.past : 0),
    y: 2 * cigarRadius(vitola) + CIGAR_BOX.across,
    z: 2 * cigarRadius(vitola) + 1.2,
  })
  const near = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }, digits = 9): void => {
    expect(a.x).toBeCloseTo(b.x, digits)
    expect(a.y).toBeCloseTo(b.y, digits)
    expect(a.z).toBeCloseTo(b.z, digits)
  }
  const crossOf = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) =>
    ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x })

  it('says each rest as a seat a frame can fill, in order, taking a cigar and nothing else', () => {
    for (const rests of ASHTRAY_RESTS) {
      const made = makeWith(standInScene().scene, { rests })
      expect(made.seats.map(seat => seat.name)).toEqual(made.rests.map((_, index) => restSeatName(index)))
      for (const seat of made.seats) {
        expect(isDecorSeat(seat), seat.name).toBe(true)
        expect(seatTakes(seat, { word: 'cigar', role: 'beside-header' }), seat.name).toBe(true)
        expect(seatTakes(seat, { word: 'pen', role: 'tool' }), seat.name).toBe(false)
        expect(seat.asks, seat.name).toBeUndefined()
      }
      made.dispose()
      expect(made.seats).toEqual([])
    }
  })

  it('lays a lit cigar where cigarInRest lays it, its foot over the bowl, its head out past the rim, its own z out of the desk', () => {
    const made = makeWith(standInScene().scene, { rests: 'four' })
    made.update(0.016, 1)
    made.seats.forEach((seat, index) => {
      const rest = made.rests[index]!
      // A lit robusto, part smoked: the cigar's own length as it burns down.
      for (const length of [9.5, 11, 12.7]) {
        const box = boxOf(CIGAR_DEFAULT_VITOLA, true, length)
        const frame = seatFrame(seat, box)
        expect(frame.size, seat.name).toBeCloseTo(1, 12)
        const laid = cigarInRest(rest, { length, radius: ROBUSTO.radius })!
        near(frame.at, laid)
        // Along the rest toward the bowl; across it in the desk's plane; out of the desk.
        near(frame.x, { x: Math.cos(rest.toward), y: Math.sin(rest.toward), z: 0 })
        near(frame.z, { x: 0, y: 0, z: 1 })
        // Its lit foot `FOOT_OVER` in from the bowl's lip, whatever is left of it.
        const foot = Math.hypot(laid.x + frame.x.x * length / 2, laid.y + frame.x.y * length / 2)
        expect(foot).toBeCloseTo(ASHTRAY.lip - FOOT_OVER, 9)
      }
      // Whole, its cut foot lies as far in as a lit one's box reaches.
      const whole = seatFrame(seat, boxOf(CIGAR_DEFAULT_VITOLA, false))
      expect(whole.size).toBeCloseTo(1, 12)
      const footAt = { x: whole.at.x + whole.x.x * cigarLength(CIGAR_DEFAULT_VITOLA) / 2, y: whole.at.y + whole.x.y * cigarLength(CIGAR_DEFAULT_VITOLA) / 2, z: whole.at.z }
      near(footAt, seat.at)
      expect(whole.at.z - cigarRadius(CIGAR_DEFAULT_VITOLA)).toBeCloseTo(rest.at.z, 9)
    })
    made.dispose()
  })

  it('holds a robusto at its own size lit or whole, and every vitola at the room a robusto takes across, whatever its length', () => {
    const made = makeWith(standInScene().scene)
    const seat = made.seats[0]!
    const robusto = 2 * cigarRadius(CIGAR_DEFAULT_VITOLA) + CIGAR_BOX.across
    for (const vitola of CIGAR_VITOLAS) {
      const lit = seatFrame(seat, boxOf(vitola, true)).size
      const whole = seatFrame(seat, boxOf(vitola, false)).size
      expect(whole, vitola).toBeCloseTo(lit, 12)
      expect(whole, vitola).toBeCloseTo(robusto / (2 * cigarRadius(vitola) + CIGAR_BOX.across), 12)
      // Never far from its own size: the stoutest a little smaller, the slimmest a little larger.
      expect(whole, vitola).toBeGreaterThan(0.9)
      expect(whole, vitola).toBeLessThan(1.15)
    }
    expect(seatFrame(seat, boxOf('robusto', false)).size).toBeCloseTo(1, 12)
    made.dispose()
  })

  it('carries its seats as it is lifted, carried and tipped, so a cigar resting in it goes with it', () => {
    const { scene } = standInScene({ calm: true })
    const made = makeWith(scene, { rests: 'four' })
    made.update(0.016, 1)
    const resting = made.seats
    made.carried(true)
    made.update(0.016, 2)
    const carried = made.seats
    const tilt = ASHTRAY_HOLD.tilt
    carried.forEach((seat, index) => {
      const was = resting[index]!
      // Its own z tips toward the viewer as the ashtray does.
      near(crossOf(seat.right!, seat.up!), { x: 0, y: Math.sin(tilt), z: Math.cos(tilt) })
      // Raised as high as the ashtray is, and turned as it is.
      const y = was.at.y, z = was.at.z + ASHTRAY_DROP
      near(seat.at, { x: was.at.x, y: y * Math.cos(-tilt) - z * Math.sin(-tilt), z: y * Math.sin(-tilt) + z * Math.cos(-tilt) + ASHTRAY_HOLD.carried - ASHTRAY_DROP })
    })
    made.carried(false)
    made.update(0.016, 3)
    made.seats.forEach((seat, index) => near(seat.at, resting[index]!.at))
    made.dispose()
  })

  it('lays the shadow under a cigar laid in a rest itself, on the desk past its rim and none in its bowl; carried, it lets go', () => {
    const { scene } = standInScene({ calm: true })
    const made = makeWith(scene, { rests: 'four', made: 'glass' })
    made.update(0.016, 1)
    /** The shadow in each rest, and what turns it along its rest. */
    const turned = (parent: Node3D): Node3D[] => parent.children.filter(child => child.label === ASHTRAY_REST_SHADOW)
    const deskTurned = turned(deskOf(made).children.find(child => child.label === ASHTRAY_REST_SHADOWS)!)
    expect(deskTurned).toHaveLength(4)
    expect(turned(heldOf(made))).toHaveLength(0)
    const onDesk = deskTurned.map(one => one.children[0]!)
    expect(onDesk.every(node => !node.visible)).toBe(true)
    made.seated?.(restSeatName(1), 'cigar')
    made.update(0.016, 2)
    expect(onDesk.map(node => node.visible)).toEqual([false, true, false, false])
    // Along its rest, out from the middle, past the rim, a breath over the desk.
    const rest = made.rests[1]!
    const out = rest.toward + Math.PI
    const along = (node: Node3D): number => node.position.x * Math.cos(out) + node.position.y * Math.sin(out)
    expect(along(deskTurned[1]!) - (RESTED_UNDER.desk.to - RESTED_UNDER.desk.from) / 2).toBeCloseTo(ASHTRAY.radius, 9)
    expect(deskTurned[1]!.position.z).toBeGreaterThan(0)
    expect(deskTurned[1]!.position.z).toBeLessThan(0.05)
    expect(deskTurned[1]!.rotation.z).toBeCloseTo(out, 9)
    // Turned along its rest, it still falls away from the key, as the ashtray's own does.
    const fall = shadowFall(KEY_FROM, 1)
    const layersOf = (shadow: Node3D) => meshesOf(shadow).map(quad => quad.position)
    const last = layersOf(onDesk[1]!).at(-1)!
    const inDesk = { x: last.x * Math.cos(out) - last.y * Math.sin(out), y: last.x * Math.sin(out) + last.y * Math.cos(out) }
    expect(inDesk.x * fall.x + inDesk.y * fall.y).toBeGreaterThan(0)
    // A full shadow, even under heavy glass: a cigar is not glass.
    const strongest = (shadow: Node3D): number => Math.max(...meshesOf(shadow).map(mesh => Number((mesh.material as Made).options['alpha'])))
    const own = deskOf(made).children.find(child => child.label !== 'journal:ashtray:held' && child.label !== ASHTRAY_REST_SHADOWS)!
    expect(strongest(onDesk[1]!)).toBeGreaterThan(strongest(own) * 2)
    // Every cigar reaches past the desk's strip, burned down to its shortest
    // (its leaf alone, four fifths of it left, drawn at a robusto's room across).
    const reach = Math.min(...CIGAR_VITOLAS.map(vitola => cigarLength(vitola) * 0.78 * REST_ROOM.y / (2 * cigarRadius(vitola) + CIGAR_BOX.across)))
    expect(RESTED_UNDER.desk.to).toBeLessThan(ASHTRAY.lip - FOOT_OVER + reach)
    made.carried(true)
    made.update(0.016, 3)
    expect(onDesk[1]!.visible).toBe(false)
    made.carried(false)
    made.update(0.016, 4)
    expect(onDesk[1]!.visible).toBe(true)
    made.seated?.(restSeatName(1), null)
    made.update(0.016, 5)
    expect(onDesk.every(node => !node.visible)).toBe(true)
    made.dispose()
  })

  it('measures its rests by the cigar\'s box as the cigar says it, from the one form', () => {
    expect(CIGAR_BOX).toEqual({ past: 0.5, across: 2.4 })
    expect(REST_ROOM.x).toBeGreaterThan(Math.max(...CIGAR_VITOLAS.map(vitola => cigarLength(vitola) + 2 * CIGAR_BOX.past)))
    expect(REST_ROOM.y).toBeCloseTo(2 * ROBUSTO.radius + CIGAR_BOX.across, 12)
    // The stoutest cigar the form has lies in a rest.
    const stoutest = Math.max(...CIGAR_VITOLAS.map(vitola => cigarRadius(vitola)))
    expect(cigarInRest(ashtrayRests('two')[0]!, { length: 15, radius: stoutest })).not.toBeNull()
  })
})

describe('the ashtray\'s words', () => {
  const locales = shippedLocales(paths.catalogs)

  it('are a sound fragment in the fourteen locales the shell ships', () => {
    expect([...locales].sort()).toEqual(['ar', 'de', 'en', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pt', 'ru', 'tr', 'zh'])
    expect(fragmentProblems(WORDS, locales)).toEqual([])
    expect(Object.keys(WORDS).sort()).toEqual([...locales].sort())
  })

  it('say every key the ashtray uses, every value of every prop, and nothing more, all under journal.ashtray', () => {
    const used = [
      ...Object.values(ASHTRAY_KEYS),
      ...ASHTRAY_MADE.map(made => ashtrayChoiceKey('made', made)),
      ...ASHTRAY_RESTS.map(rests => ashtrayChoiceKey('rests', rests)),
      ...(['made', 'rests'] as const).map(field => ashtrayChangeKey(field)),
    ].sort()
    expect(Object.keys(WORDS['en']!).sort()).toEqual(used)
    for (const key of used) expect(key.startsWith('journal.ashtray.')).toBe(true)
    for (const locale of locales.filter(locale => locale !== 'en')) {
      for (const key of [ASHTRAY_KEYS.hint, ASHTRAY_KEYS.empty, ashtrayChangeKey('made'), ashtrayChangeKey('rests')]) {
        expect(WORDS[locale]![key], `${locale} ${key}`).not.toBe(WORDS['en']![key])
      }
    }
  })

  it('asks for nothing only a pointer can do: up close it says the choices are laid out, not which part to press', () => {
    for (const locale of Object.keys(WORDS)) expect(WORDS[locale]![ASHTRAY_KEYS.hint], locale).toBeTruthy()
    expect(WORDS['en']![ASHTRAY_KEYS.hint]).not.toMatch(/press its side|its rim to/i)
    expect(WORDS['en']![ASHTRAY_KEYS.hint]).toMatch(/laid out in front of it/)
  })

  it('reads how it is set, in the participant\'s language where the scene has the words', () => {
    expect(ashtrayDescribed({ made: 'glass', rests: 'four', ash: 0.5 })).toBe('heavy glass, four cigar rests, ash in the bowl')
    expect(ashtrayDescribed({ made: 'red', rests: 'two', ash: 0 })).toBe('house red glaze, two cigar rests, clean, no ash')
    const japanese = (key: string): string => WORDS['ja']![key] ?? key
    expect(ashtrayDescribed({ made: 'cream', rests: 'two', ash: 0 }, japanese))
      .toBe([WORDS['ja']!['journal.ashtray.made.cream'], WORDS['ja']!['journal.ashtray.rests.two'], WORDS['ja']!['journal.ashtray.ash.clean']].join(', '))
    expect(ashtrayWord(ASHTRAY_KEYS.label, key => key)).toBe('an ashtray')
  })
})

// ── its bee ───────────────────────────────────────────────────────────

describe('the ashtray\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>

  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })

  afterEach(() => {
    Reflect.deleteProperty(window, 'ioc')
  })

  it('offers the word with its role, and brings the ashtray only when the registry is asked to', async () => {
    await import('./ashtray.drone.js')
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)

    expect(registry.names()).toEqual(['ashtray'])
    expect(registry.has('ashtray')).toBe(true)
    expect(registry.roleOf('ashtray')).toBe('prop')
    expect(registry.named('ashtray')).toBeUndefined()

    const [brought] = await registry.load(['ashtray'])
    expect(brought?.name).toBe('ashtray')
    expect(brought?.label).toBe(ashtrayDecor.label)
    expect(decorRole(brought!)).toBe('prop')
    expect(registry.named('ashtray')).toBe(brought)
  }, 30_000)

  it('registers itself, and does nothing when pulsed', async () => {
    const bee = await import('./ashtray.drone.js')
    const drone = ioc.get(BEE_KEY) as { pulse(grammar: string): Promise<void>; iocKey: string }
    expect(drone).toBeInstanceOf(bee.AshtrayDecorDrone)
    expect(drone.iocKey).toBe(BEE_KEY)
    const before = [...ioc.services.keys()]
    await drone.pulse('')
    expect([...ioc.services.keys()]).toEqual(before)
  }, 30_000)
})

// ── its directory ─────────────────────────────────────────────────────

describe('the ashtray\'s directory', () => {
  it('has the parts every artifact has, and its words', () => {
    const names = readdirSync(here)
    for (const part of ['ashtray.drone.ts', 'ashtray-decor.ts', 'ashtray.fixtures.ts', 'ashtray.spec.ts', 'words']) expect(names).toContain(part)
    expect(readdirSync(join(here, 'words'))).toEqual(['words.json'])
  })

  it('registers from its bee only, and the bee brings the ashtray\'s code only when it is wanted', () => {
    const bee = readFileSync(join(here, 'ashtray.drone.ts'), 'utf8')
    const atLoad = loadedAtLoad(bee)
    expect(atLoad.filter(spec => spec.startsWith('.') && resolve(here, spec).startsWith(here + sep))).toEqual([])
    expect(atLoad.sort()).toEqual(['../../kit/decor.js', '@hypercomb/core'])
    expect(bee).toContain('import(\'./ashtray-decor.js\')')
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
    for (const path of sourcesHere().filter(path => !path.endsWith('.spec.ts'))) {
      const loads = loadedAtLoad(readFileSync(path, 'utf8'))
      expect(loads.filter(spec => spec === 'pixi.js' || spec.startsWith('@pixi/')), path).toEqual([])
    }
  })

  it('holds no colour of its own: every colour is the look\'s', () => {
    const LITERAL = /(?<![\w.])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b(?!\s*[=(:?!])|\b0x[0-9a-f]{6}\b|\b(?:rgba?|hsla?|oklch|oklab|color-mix)\(/i
    const holders = sourcesHere()
      .filter(path => !path.endsWith('.spec.ts'))
      .filter(path => LITERAL.test(readFileSync(path, 'utf8')))
    expect(holders).toEqual([])
  })
})

describe('the ash, painted', () => {
  const W = 32, H = 64
  const rowShade = (bytes: Uint8Array, width: number, y: number): number => { let sum = 0; for (let x = 0; x < width; x++) { const i = (y * width + x) * 4; sum += bytes[i]! + bytes[i + 1]! + bytes[i + 2]! } return sum / width / 3 }
  const rowOf = (v: number): number => Math.min(H - 1, Math.floor(v * H))

  it('paints a piece opaque, and a bed opaque at its middle thinning to nothing at its edge, the same seed the same picture', () => {
    for (const kind of ['piece', 'bed'] as const) {
      const one = paintAsh(kind, W, H), two = paintAsh(kind, W, H)
      expect(one.length).toBe(W * H * 4)
      expect(Buffer.from(one).equals(Buffer.from(two))).toBe(true)
      if (kind === 'piece') for (let i = 3; i < one.length; i += 4) expect(one[i]).toBe(255)
    }
    const bed = paintAsh('bed', 64, 64, 3, { pieces: ashLaid(1), bed: ashBed(1) })
    const alphaAt = (u: number, v: number): number => bed[(Math.floor(v * 64) * 64 + Math.floor(u * 64)) * 4 + 3]!
    expect(alphaAt(0.5, 0.5)).toBe(255)
    // Past its furthest lobe, nothing; between, it thins.
    expect(alphaAt(0.01, 0.5)).toBe(0)
    expect(alphaAt(0.99, 0.99)).toBe(0)
    const along = Array.from({ length: 32 }, (_, k) => alphaAt(0.5 + k / 64, 0.5))
    for (let k = 1; k < along.length; k++) expect(along[k]!).toBeLessThanOrEqual(along[k - 1]!)
    expect(along.some(a => a > 0 && a < 255)).toBe(true)
  })

  it('keeps every colour inside the look\'s ash, from char to pale', () => {
    const [pale, char] = [rgb(BURN_TINT.ash.pale), rgb(BURN_TINT.ash.char)]
    for (const bytes of [paintAsh('piece', W, H), paintAsh('bed', W, H, 3, { pieces: ashLaid(1), bed: ashBed(1) })]) {
      for (let i = 0; i < bytes.length; i += 4) for (let k = 0; k < 3; k++) {
        expect(bytes[i + k]!).toBeGreaterThanOrEqual(Math.min(pale[k]!, char[k]!) - 1)
        expect(bytes[i + k]!).toBeLessThanOrEqual(Math.max(pale[k]!, char[k]!) + 1)
      }
    }
  })

  it('paints a piece as the cigar\'s own ash: its side mostly the mid grey, its broken face darker toward its middle, its cone charcoal at its point', () => {
    const piece = paintAsh('piece', W, H)
    const mid = rgb(BURN_TINT.ash.mid), pale = rgb(BURN_TINT.ash.pale), char = rgb(BURN_TINT.ash.char)
    const grey = (c: number[]): number => (c[0]! + c[1]! + c[2]!) / 3
    // The side, on average, nearer the mid grey than the pale.
    let side = 0, rows = 0
    for (let y = rowOf(PIECE_BANDS.side[0] + 0.05); y < rowOf(PIECE_BANDS.side[1] - 0.02); y++) { side += rowShade(piece, W, y); rows++ }
    side /= rows
    expect(Math.abs(side - grey(mid))).toBeLessThan(Math.abs(side - grey(pale)))
    expect(side).toBeGreaterThan(grey(mid) - 12)
    // The faces darker than the side, toward char.
    expect(rowShade(piece, W, 0)).toBeLessThan(side - 20)
    expect(rowShade(piece, W, H - 1)).toBeLessThan(side - 30)
    expect(rowShade(piece, W, H - 1)).toBeLessThan(grey(char) + 20)
    // No rings on the broken face: each row of it is one shade round.
    const broken = rowOf(PIECE_BANDS.broken[1] * 0.5)
    const spread = (y: number): number => { const g: number[] = []; for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; g.push((piece[i]! + piece[i + 1]! + piece[i + 2]!) / 3) } return Math.max(...g) - Math.min(...g) }
    expect(spread(broken)).toBeLessThan(30)
  })

  it('darkens the bed in a soft disc under each piece, so each sits down in it', () => {
    const pieces = ashLaid(1), bed = ashBed(1)
    const plain = paintAsh('bed', 96, 48, 3)
    const lying = paintAsh('bed', 96, 48, 3, { pieces, bed })
    const shadeAt = (bytes: Uint8Array, x: number, y: number): number => { const i = (y * 96 + x) * 4; return bytes[i]! + bytes[i + 1]! + bytes[i + 2]! }
    let under = 0, darker = 0, away = 0, same = 0
    for (let y = 0; y < 48; y++) for (let x = 0; x < 96; x++) {
      const at = bedPoint((x + 0.5) / 96, (y + 0.5) / 48, bed)
      const near = Math.min(...pieces.map(piece => nearPiece(at.x, at.y, piece) / piece.radius))
      if (near < 0.3) { under++; if (shadeAt(lying, x, y) < shadeAt(plain, x, y) - 30) darker++ }
      if (near > 1.6) { away++; if (shadeAt(lying, x, y) === shadeAt(plain, x, y)) same++ }
    }
    expect(under).toBeGreaterThan(20)
    expect(darker / under).toBeGreaterThan(0.95)
    expect(same / away).toBeGreaterThan(0.95)
  })

  it('cracks a piece\'s side into flakes, each its own shade, with fine dark cracks between them, and no rings round it', () => {
    const piece = paintAsh('piece', 64, 128, 11)
    const shade = (x: number, y: number): number => { const i = (y * 64 + x) * 4; return (piece[i]! + piece[i + 1]! + piece[i + 2]!) / 3 }
    const from = Math.ceil((PIECE_BANDS.side[0] + 0.05) * 128), to = Math.floor((PIECE_BANDS.side[1] - 0.05) * 128)
    // Down a line along it, the shade changes from flake to flake; across
    // the rows, no row is one shade round (as a ring would be).
    let flat = 0
    for (let y = from; y < to; y++) {
      let lo = Infinity, hi = -Infinity
      for (let x = 0; x < 64; x++) { lo = Math.min(lo, shade(x, y)); hi = Math.max(hi, shade(x, y)) }
      if (hi - lo < 8) flat++
    }
    expect(flat).toBe(0)
    // Some texels are cracks: darker than the side's middle by a good step.
    let sum = 0, n = 0
    for (let y = from; y < to; y++) for (let x = 0; x < 64; x++) { sum += shade(x, y); n++ }
    const middle = sum / n
    let cracks = 0
    for (let y = from; y < to; y++) for (let x = 0; x < 64; x++) if (shade(x, y) < middle - 25) cracks++
    expect(cracks / n).toBeGreaterThan(0.02)
    expect(cracks / n).toBeLessThan(0.3)
    expect(ASH_CRUST.crack).toBeLessThan(0.2)
  })

  it('paints smaller by tier', () => {
    expect(ASH_MAP.high.along).toBeGreaterThan(ASH_MAP.mid.along)
    expect(ASH_MAP.mid.along).toBeGreaterThan(ASH_MAP.low.along)
    expect(ASH_MAP.high.bed).toBeGreaterThan(ASH_MAP.low.bed)
    expect(GLAZE_MAP.high.around).toBeGreaterThan(GLAZE_MAP.low.around)
  })
})
