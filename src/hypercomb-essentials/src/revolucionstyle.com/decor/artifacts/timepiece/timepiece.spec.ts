// revolucionstyle.com/decor/artifacts/timepiece/timepiece.spec.ts
//
// THE TIMEPIECE, AS AN ARTIFACT DIRECTORY (plan 5.1, 9.3 W2-04). It states
// what the contract asks (a role, a schema, a still, an aspect, fixtures)
// and conforms; what it counts is a stopwatch's arithmetic, in whole minutes
// the entry can hold; its shapes keep the budget and face outward; its dial
// paints every numeral and the burn time; its words are a sound fragment in
// every locale; its bee offers the word with its role and brings it only
// when the registry is asked to; and nothing in the directory reaches into
// another artifact or holds a colour of its own.
//
// AND IT IS MADE AND PRESSED, with a lent library that only writes down
// what it was asked (as the pen's spec does): it conforms with a lent
// context; a press starts it and keeps nothing on its tile, a second stops
// it and writes into the entry exactly the minutes its face showed; started
// again it runs on; made again in the same room it finds its run, in
// another entry it never does; a run left a day is stale and writes
// nothing; the entry's minutes changed elsewhere end a run; a burn time
// chosen on the sheet becomes the entry's minutes; nothing hosting it, it
// counts by the frame's time and never the wall clock's; the pusher is
// heard across its reach, sets it back and takes the minutes out; its acts
// say what can be done now; it says how it stands; what it measured is the
// first answer it offers the sheet; drawn small its face is the burn time
// alone; taken up and let go it rises and lies down, its held shadow made
// when it is first lifted and thrown once; less motion makes every move
// arrive at once; its dial is painted on its first step, not when made; a
// change of look makes it again; and letting it go twice is safe. What it
// looks like is proved by stills (the W2-04 report).

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import type * as P from '@pixi/3d'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DECOR_REGISTRY_KEY, DecorRegistry, conformDecor, decorDefaults, decorRole, type DecorContext, type DecorValue,
} from '../../kit/decor.js'
import type { DecorScene } from '../../kit/scene.js'
import { EVENING_LOOK, LOOK, lookWith } from '../../look/journal-look.js'
import { fragmentProblems, paths, shippedLocales, type Words } from '../../../journal/words/assemble-words.mjs'
import {
  MINUTES_MOST, TIMEPIECE_MINUTES_WORD, TIMEPIECE_SPANS,
  burnId, burnMinutes, burnMinutesOf, elapsedMs, handTurns, isBurnMinutes, isStale, minutesOfAnswers, readingOf, readout, shownMinutes,
  spanMinutes, startedFor,
} from './timepiece-clock.js'
import {
  HELD_SHADOW, TIMEPIECE_PART_LABEL, TIMEPIECE_SCHEMA, frameClock, makeTimepiece, timepieceChoices, timepieceDecor, timepieceTones,
  type TimepieceInstance, type TimepieceProps,
} from './timepiece-decor.js'
import { FACE_SIZE, WORD_FLOOR, dialNumerals, dialTicks, faceTones, paintFace, twoLines, type FaceBrush } from './timepiece-face.js'
import {
  AROUND, BOW, CASE, CROWN, DIAL, FACE_BOLD_BELOW, HANDS, LIFT, PUSHER, TIMEPIECE_REST,
  bowArrays, bowPose, caseArrays, caseProfile, crownArrays, crystalArrays, faceDisc, handArrays, handOutline, hubArrays,
  SHEEN, crystalSheenArrays, pendantArrays, pinArrays, pusherArrays, pusherReachArrays, pusherTurn, skeletonOutlines, slab, standOn, timepiecePose, timepieceRoom,
  triangles, type ShapeArrays,
} from './timepiece-shape.js'
import { timepieceFixtures } from './timepiece.fixtures.js'
import {
  BURN_KEYS, BURN_STARTERS, STATE_KEYS, TIMEPIECE_ACTS, TIMEPIECE_KEYS, TIMEPIECE_WORD, burnStarter, burnWords, timepieceActKey,
  timepieceDescribed, timepieceEnglish, timepieceSpanKey, timepieceWord,
} from './timepiece-words.js'

const here = dirname(fileURLToPath(import.meta.url))
const ARTIFACTS = resolve(here, '..')
const BEE_KEY = '@revolucionstyle.com/TimepieceDecorDrone'

/** CT10: what one artifact may draw. */
const TRIANGLE_BUDGET = 20_000
const MINUTE = 60_000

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

/** The modules a source runs at load (type-only imports left out). */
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

describe('the timepiece', () => {
  it('states its role, its one setting, its aspect and its still, no depth, and conforms with its fixtures', () => {
    expect(timepieceDecor.name).toBe('timepiece')
    expect(timepieceDecor.name).toBe(TIMEPIECE_WORD)
    expect(timepieceDecor.role).toBe('prop')
    expect(decorRole(timepieceDecor)).toBe('prop')
    // A run is the room's and the burn time the entry's: its tile keeps only its dial.
    expect(Object.keys(timepieceDecor.schema)).toEqual(['span'])
    expect(decorDefaults(TIMEPIECE_SCHEMA)).toEqual({ span: 'two-hours' })
    // A press in the room starts and stops it: it has no depth to go into.
    expect(timepieceDecor.depth).toBeUndefined()
    expect(timepieceDecor.still).toEqual({ at: 2 })
    expect(timepieceDecor.aspect?.part).toBe('Burn time')
    expect(timepieceDecor.aspect?.partKey).toBe(TIMEPIECE_KEYS.part)
    expect(timepieceDecor.aspect?.names).toBeUndefined()
    expect(conformDecor(timepieceDecor, timepieceFixtures)).toEqual([])
  })

  it('shows both dials among its fixtures, and holds no moment of the wall clock', () => {
    const shown = timepieceFixtures.map(fixture => ({ ...decorDefaults(TIMEPIECE_SCHEMA), ...fixture.props }))
    expect([...new Set(shown.map(props => props.span))].sort()).toEqual([...TIMEPIECE_SPANS].sort())
    for (const props of shown) expect(Object.keys(props)).toEqual(['span'])
  })

  it('never sways on its own, and is looked at from in front and a little above', () => {
    expect(TIMEPIECE_REST).toEqual({ yaw: 0, pitch: 0.18, sway: 0 })
  })

  it('is called and explained by its own keys, in its own English', () => {
    expect(timepieceDecor.labelKey).toBe(TIMEPIECE_KEYS.label)
    expect(timepieceDecor.hintKey).toBe(TIMEPIECE_KEYS.hint)
    expect(timepieceDecor.label).toBe('a timepiece')
    expect(timepieceDecor.hint).toMatch(/^Press the timepiece to start timing/)
  })
})

// ── what it counts ────────────────────────────────────────────────────

describe('the timepiece\'s arithmetic', () => {
  const T = Date.UTC(2026, 11, 11, 19, 0, 0)

  it('counts from the moment it holds, never below nought and never past a day', () => {
    expect(elapsedMs(0, T)).toBe(0)
    expect(elapsedMs(T - 42 * MINUTE, T)).toBe(42 * MINUTE)
    expect(elapsedMs(T + MINUTE, T)).toBe(0)
    expect(elapsedMs(T - 3 * 24 * 60 * MINUTE, T)).toBe(MINUTES_MOST * MINUTE)
    expect(elapsedMs(Number.NaN, T)).toBe(0)
  })

  it('keeps whole minutes the entry can hold: what the face shows, one at least, a day at most', () => {
    expect(burnMinutes(0)).toBe(1)
    expect(burnMinutes(89_000)).toBe(1)
    expect(burnMinutes(119_999)).toBe(1)
    expect(burnMinutes(120_000)).toBe(2)
    // One rule for the face and the stop: never a minute the face did not show.
    for (const ms of [61_000, 74.6 * MINUTE, 74.99 * MINUTE, 3 * MINUTE + 59_999]) expect(burnMinutes(ms)).toBe(shownMinutes(ms))
    expect(burnMinutes(9e12)).toBe(MINUTES_MOST)
    for (const minutes of [1, 75, MINUTES_MOST]) expect(isBurnMinutes(minutes)).toBe(true)
    for (const not of [0, 1.5, MINUTES_MOST + 1, '75', -3]) expect(isBurnMinutes(not)).toBe(false)
  })

  it('calls a run left a day or more stale', () => {
    expect(isStale(T - (MINUTES_MOST - 1) * MINUTE, T)).toBe(false)
    expect(isStale(T - MINUTES_MOST * MINUTE, T)).toBe(true)
    expect(isStale(0, T)).toBe(false)
    expect(isStale(Number.NaN, T)).toBe(false)
  })

  it('reads a burn time chosen on the sheet as the minutes it stands for', () => {
    expect(minutesOfAnswers(undefined)).toBe(0)
    expect(minutesOfAnswers(['burn-90'])).toBe(90)
    expect(minutesOfAnswers(['burn-90', 'about an hour'])).toBe(90)
    expect(minutesOfAnswers(['burn-45', 'burn-90'])).toBe(90)
    expect(minutesOfAnswers(['burn-0', 75])).toBe(0)
  })

  it('reads the entry\'s burn time as the last whole minutes it holds', () => {
    expect(readingOf(undefined)).toBe(0)
    expect(readingOf([])).toBe(0)
    expect(readingOf([40, 75])).toBe(75)
    expect(readingOf([40, 'an hour', 0])).toBe(40)
  })

  it('runs on from a reading: what it holds is now less the reading', () => {
    expect(startedFor(12, T)).toBe(T - 12 * MINUTE)
    expect(elapsedMs(startedFor(12, T), T + 3 * MINUTE)).toBe(15 * MINUTE)
    // From nought it holds now: never nought, which would read as stopped.
    expect(startedFor(0, T)).toBe(T)
    expect(startedFor(0, 0)).toBeGreaterThan(0)
  })

  it('points the minute hand over the dial\'s span and beats the seconds hand', () => {
    expect(spanMinutes('two-hours')).toBe(120)
    expect(spanMinutes('hour')).toBe(60)
    expect(handTurns(30 * MINUTE, 'two-hours').minute).toBeCloseTo(0.25, 9)
    expect(handTurns(30 * MINUTE, 'hour').minute).toBeCloseTo(0.5, 9)
    expect(handTurns(130 * MINUTE, 'two-hours').minute).toBeCloseTo(10 / 120, 9)
    // In fifths of a second, or whole seconds where less motion is asked.
    expect(handTurns(15_350, 'hour').second).toBeCloseTo(15.2 / 60, 9)
    expect(handTurns(15_350, 'hour', true).second).toBeCloseTo(15 / 60, 9)
  })

  it('prints hours and two figures of minutes, and offers burn times under ids that keep the number', () => {
    expect(readout(0)).toBe('0:00')
    expect(readout(7)).toBe('0:07')
    expect(readout(75)).toBe('1:15')
    expect(readout(MINUTES_MOST + 50)).toBe('24:00')
    expect(shownMinutes(59_999)).toBe(0)
    expect(burnId(75)).toBe('burn-75')
    expect(burnMinutesOf('burn-75')).toBe(75)
    for (const not of ['burn-0', 'burn-9999', 'burn-', 'minutes-75', 75, null]) expect(burnMinutesOf(not)).toBe(0)
    expect(BURN_STARTERS.every(isBurnMinutes)).toBe(true)
  })

  it('offers burn times from its starter list, a data resource beside it, read as every list is', () => {
    const list = burnStarter()
    expect(list.word).toBe(TIMEPIECE_WORD)
    expect(list.values.map(value => value.id)).toEqual(BURN_STARTERS.map(burnId))
    expect(BURN_STARTERS).toEqual([30, 45, 60, 75, 90, 120])
    const raw = JSON.parse(readFileSync(join(here, 'burn-starter.json'), 'utf8')) as unknown
    expect(burnStarter(raw)).toEqual(list)
    expect(() => burnStarter({ kind: 'choice-list', word: TIMEPIECE_WORD, values: [{ id: 'a-long-while' }] })).toThrow()
    expect(() => burnStarter({ kind: 'choice-list', word: 'cut', values: [{ id: 'burn-30' }] })).toThrow()
    // Nothing in the code keeps a second list of them.
    for (const path of sourcesHere().filter(path => !path.endsWith('.spec.ts'))) {
      expect(readFileSync(path, 'utf8'), path).not.toMatch(/\[\s*30\s*,\s*45\s*,/)
    }
  })
})

// ── its shapes ────────────────────────────────────────────────────────

/** Triangles whose winding disagrees with their normals: each is drawn
 *  from the side its normals face, so none may disagree. */
function inwardFaces(arrays: ShapeArrays): number {
  const { positions: p, normals: n, indices } = arrays
  let wrong = 0
  for (let at = 0; at < indices.length; at += 3) {
    const [a, b, c] = [indices[at]! * 3, indices[at + 1]! * 3, indices[at + 2]! * 3]
    const ux = p[b]! - p[a]!, uy = p[b + 1]! - p[a + 1]!, uz = p[b + 2]! - p[a + 2]!
    const vx = p[c]! - p[a]!, vy = p[c + 1]! - p[a + 1]!, vz = p[c + 2]! - p[a + 2]!
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx
    if (Math.hypot(fx, fy, fz) < 1e-9) continue
    const mx = n[a]! + n[b]! + n[c]!, my = n[a + 1]! + n[b + 1]! + n[c + 1]!, mz = n[a + 2]! + n[b + 2]! + n[c + 2]!
    if (fx * mx + fy * my + fz * mz <= 0) wrong++
  }
  return wrong
}

describe('the timepiece\'s shapes', () => {
  const tiers = ['high', 'mid', 'low'] as const
  const everything = (tier: typeof tiers[number]): Record<string, ShapeArrays> => ({
    case: caseArrays(tier), face: faceDisc(CASE.face, CASE.faceAt, AROUND[tier]), crystal: crystalArrays(tier),
    minute: handArrays(HANDS.minute), second: handArrays(HANDS.second),
    hub: hubArrays(HANDS.hub.radius, HANDS.hub.rise, tier), crown: crownArrays(tier), pendant: pendantArrays(tier),
    pin: pinArrays(tier), bow: bowArrays(tier), pusher: pusherArrays(tier), reach: pusherReachArrays(tier), sheen: crystalSheenArrays(tier),
  })

  it('keeps CT10\'s triangle budget at every tier, and draws fewer at the lower ones', () => {
    const count = (tier: typeof tiers[number]): number => Object.values(everything(tier)).reduce((sum, arrays) => sum + triangles(arrays), 0)
    for (const tier of tiers) expect(count(tier), tier).toBeLessThan(TRIANGLE_BUDGET)
    expect(count('low')).toBeLessThan(count('mid'))
    expect(count('mid')).toBeLessThan(count('high'))
  })

  it('faces every surface outward, so each is drawn from the side it is seen from', () => {
    for (const [name, arrays] of Object.entries(everything('mid'))) expect(inwardFaces(arrays), name).toBe(0)
    expect(inwardFaces(slab(handOutline(HANDS.minute), 0, 1))).toBe(0)
    for (const outline of skeletonOutlines(HANDS.minute)) expect(inwardFaces(slab(outline, 0, 1))).toBe(0)
  })

  it('lays the burn time under the hub, clear of the hand at nought, the seconds dial and the numerals', () => {
    const F = CASE.face
    const window = { top: (DIAL.readout.y + DIAL.readout.height / 2) * F, bottom: (DIAL.readout.y - DIAL.readout.height / 2) * F }
    // Below the middle: the minute hand at nought points away from it.
    expect(window.top).toBeLessThan(-HANDS.hub.radius)
    // The hand's tail ends inside the hub's shadow, short of the window and its word.
    expect(HANDS.minute.tail).toBeLessThan(Math.abs(window.top))
    expect(HANDS.minute.tail).toBeLessThan(0.12 * F)
    // Wherever the hand points, over the window and its word it is only its hairline spine.
    const word = Math.abs(DIAL.label.y) * F + 0.035 * F
    expect(HANDS.minute.open.from).toBeLessThanOrEqual(Math.abs(window.top))
    expect(HANDS.minute.open.to).toBeGreaterThanOrEqual(word)
    expect(HANDS.minute.open.spine).toBeLessThan(HANDS.minute.broad / 3)
    // The seconds dial at nine sits inside the numerals and clear of the window.
    const seconds = DIAL.seconds
    expect(seconds.y).toBe(0)
    expect(seconds.x).toBeLessThan(0)
    expect(Math.abs(seconds.x) + seconds.radius).toBeLessThan(DIAL.numerals - 0.08)
    expect(seconds.y - seconds.radius).toBeGreaterThan(DIAL.readout.y + DIAL.readout.height / 2)
    expect(seconds.y - seconds.radius).toBeGreaterThan(DIAL.bold.y + DIAL.bold.height / 2)
    // The word stays above the numeral at six.
    expect(DIAL.label.y - 0.06).toBeGreaterThan(-DIAL.numerals + 0.078)
    // Drawn small, the wide window lies inside the hand's opening too.
    expect(Math.hypot(DIAL.bold.width / 2, Math.abs(DIAL.bold.y) + DIAL.bold.height / 2) * F).toBeLessThanOrEqual(HANDS.minute.open.to)
    // The seconds hand turns inside its own little dial.
    expect(HANDS.second.tip).toBeLessThan(seconds.radius * F)
  })

  it('lays the key across the upper left of the dome, over the minute track and never over the numerals', () => {
    const sheen = crystalSheenArrays('mid')
    const F = CASE.face
    let inner = Infinity, outer = 0
    for (let at = 0; at < sheen.positions.length; at += 3) {
      const r = Math.hypot(sheen.positions[at]!, sheen.positions[at + 1]!)
      inner = Math.min(inner, r); outer = Math.max(outer, r)
      // Upper left: toward twelve, and left of the middle.
      expect(sheen.positions[at + 1]!).toBeGreaterThan(0)
      expect(sheen.positions[at]!).toBeLessThan(0)
      // Over the glass, never under it.
      expect(sheen.positions[at + 2]!).toBeGreaterThan(CASE.bezelTop - 0.04)
    }
    expect(inner / F).toBeGreaterThan(DIAL.numerals + 0.08)
    expect(outer).toBeLessThanOrEqual(CASE.crystalRim)
    expect(SHEEN.around[0]).toBeGreaterThan(0.25)
  })

  it('domes its crystal high enough over the bezel for the key to lie across it', () => {
    expect(CASE.crystalTop - CASE.bezelTop).toBeGreaterThanOrEqual(0.4)
    const top = crystalArrays('mid')
    let highest = 0
    for (let at = 2; at < top.positions.length; at += 3) highest = Math.max(highest, top.positions[at]!)
    expect(highest).toBeGreaterThan(CASE.crystalTop - 0.05)
  })

  it('hears the pusher across a finger\'s width round its cap, clear of the crown', () => {
    expect(PUSHER.reach.radius).toBeGreaterThanOrEqual(0.5)
    expect(PUSHER.reach.from).toBeLessThanOrEqual(PUSHER.cap.from)
    expect(PUSHER.reach.to).toBeGreaterThan(PUSHER.cap.to + 0.3)
    // The nearest the reach comes to the crown's knob, along the pusher's line.
    const turn = -pusherTurn()
    const near = (d: number): [number, number] => [Math.sin(turn) * d, Math.cos(turn) * d]
    const knob = { x: 0, y: (CROWN.knob.from + CROWN.knob.to) / 2 }
    let closest = Infinity
    for (let d = PUSHER.reach.from; d <= PUSHER.reach.to; d += 0.01) {
      const [x, y] = near(d)
      closest = Math.min(closest, Math.hypot(x - knob.x, y - knob.y))
    }
    expect(closest - PUSHER.reach.radius).toBeGreaterThan(CROWN.knob.radius + 0.5)
  })

  it('stands a turned shape on its axis by a rotation: its first ring is where its axis now runs', () => {
    const stood = standOn({ positions: Float32Array.of(1, 2, 3), normals: Float32Array.of(1, 0, 0), uvs: Float32Array.of(0, 0), indices: new Uint32Array() }, 'z')
    expect([...stood.positions]).toEqual([2, 3, 1])
    expect([...stood.normals]).toEqual([0, 0, 1])
    const along = standOn({ positions: Float32Array.of(1, 2, 3), normals: Float32Array.of(1, 0, 0), uvs: Float32Array.of(0, 0), indices: new Uint32Array() }, 'y')
    expect([...along.positions]).toEqual([3, 1, 2])
    expect([...along.normals]).toEqual([0, 1, 0])
  })

  it('rests on its back: the case touches the desk only at its middle, and its face lies inside its lip under the crystal', () => {
    const profile = caseProfile()
    expect(profile[0]).toEqual({ x: 0, r: 0 })
    expect(Math.min(...profile.map(ring => ring.x))).toBe(0)
    expect(Math.max(...profile.map(ring => ring.r))).toBe(CASE.radius)
    expect(profile[profile.length - 1]).toEqual({ x: CASE.faceAt, r: CASE.face })
    expect(CASE.faceAt + HANDS.minute.lift + HANDS.minute.thick + HANDS.hub.rise).toBeLessThan(CASE.bezelTop)
    expect(CASE.crystalTop).toBeGreaterThan(CASE.bezelTop)
    // The face's picture is laid across it, twelve at the picture's top.
    const face = faceDisc(2, 0, 8)
    const top = [...Array(face.positions.length / 3).keys()].find(at => face.positions[at * 3 + 1]! > 1.99)!
    expect(face.uvs[top * 2 + 1]).toBeCloseTo(0, 6)
  })

  it('hinges the bow on the pendant and dips it till its top rests on the desk, clear of the crown', () => {
    const pose = bowPose()
    expect(pose.at.z).toBe(CASE.middle)
    expect(pose.at.y).toBeGreaterThan(CROWN.pendant.from)
    expect(pose.at.y).toBeLessThan(CROWN.pendant.to)
    const top = BOW.centre.y + BOW.major - pose.at.y
    // Dipped, its top lies a tube's radius over the desk.
    expect(pose.at.z - top * Math.sin(pose.dip) / Math.cos(pose.dip)).toBeCloseTo(BOW.minor, 6)
    // The crown passes inside it.
    expect(BOW.centre.y + BOW.major - BOW.minor).toBeGreaterThan(CROWN.cap.to)
  })

  it('takes one room however it is handled, and rises off the desk only as far as it is lifted', () => {
    const room = timepieceRoom()
    expect(room.extent.x).toBeCloseTo(CASE.radius * 2, 6)
    expect(room.extent.z).toBe(CASE.crystalTop)
    expect(timepiecePose(0, 0)).toEqual({ z: 0, tip: 0, turn: 0 })
    expect(timepiecePose(0, 1).z).toBe(LIFT.hovered)
    expect(timepiecePose(1, 1)).toEqual({ z: LIFT.carried, tip: LIFT.tip, turn: LIFT.turn })
  })
})

// ── its dial ──────────────────────────────────────────────────────────

/** A brush that writes down what it was asked to paint. */
function recordingBrush() {
  const said: { text: string; font: string; fill: unknown }[] = []
  const fills: unknown[] = []
  const strokes: unknown[] = []
  const brush = {
    fillStyle: '' as unknown, strokeStyle: '' as unknown, lineWidth: 1, lineCap: 'butt', font: '', textAlign: 'start', textBaseline: 'alphabetic',
    save() {}, restore() {}, beginPath() {}, arc() {}, closePath() {}, moveTo() {}, lineTo() {}, translate() {}, rotate() {}, fillRect() {},
    fill() { fills.push(brush.fillStyle) },
    stroke() { strokes.push(brush.strokeStyle) },
    fillText(text: string) { said.push({ text, font: brush.font, fill: brush.fillStyle }) },
    // Each letter a little over half as wide as the font is tall, as a face's letters are.
    measureText(text: string) { return { width: text.length * 0.55 * Number(/(\d+(?:\.\d+)?)px/.exec(brush.font)?.[1] ?? 18) } },
    createRadialGradient() { return { stops: [] as unknown[], addColorStop(_at: number, colour: string) { this.stops.push(colour) } } },
  }
  return { brush: brush as unknown as FaceBrush, said, fills, strokes }
}

describe('the timepiece\'s dial', () => {
  it('numbers twelve places round the span, the span at twelve, and ticks every minute', () => {
    expect(dialNumerals('two-hours')).toEqual(['10', '20', '30', '40', '50', '60', '70', '80', '90', '100', '110', '120'])
    expect(dialNumerals('hour')).toEqual(['5', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55', '60'])
    const ticks = dialTicks('two-hours')
    expect(ticks).toHaveLength(120)
    expect(ticks.filter(tick => tick.kind === 'major')).toHaveLength(12)
    expect(ticks.filter(tick => tick.kind === 'five')).toHaveLength(12)
    expect(dialTicks('hour').filter(tick => tick.kind === 'major')).toHaveLength(12)
  })

  it('paints every numeral, the burn time and its word, in the look\'s inks', () => {
    const { brush, said, strokes } = recordingBrush()
    paintFace(brush, FACE_SIZE.high, { look: LOOK, span: 'two-hours', reading: '1:15', word: 'burn time' })
    const texts = said.map(one => one.text)
    for (const numeral of dialNumerals('two-hours')) expect(texts).toContain(numeral)
    expect(texts).toContain('1:15')
    expect(texts).toContain('burn time')
    const tones = faceTones(LOOK)
    expect(said.find(one => one.text === '1:15')?.fill).toBe(tones.figures)
    expect(said.find(one => one.text === 'burn time')?.fill).toBe(tones.word)
    expect(strokes).toContain(tones.ring)
    expect(said.every(one => /Inter/.test(one.font))).toBe(true)
  })

  const pixelsOf = (font: string): number => Number(/(\d+(?:\.\d+)?)px/.exec(font)![1])

  it('makes a word a little too long for its place smaller, never cuts it', () => {
    const { brush, said } = recordingBrush()
    const long = 'burn time so far'
    paintFace(brush, 256, { look: LOOK, span: 'hour', reading: '0:42', word: long })
    const written = said.find(one => one.text === long)!
    expect(pixelsOf(written.font)).toBeLessThan(256 * 0.042)
    expect(pixelsOf(written.font)).toBeGreaterThanOrEqual(256 * WORD_FLOOR)
  })

  it('breaks a word that would shrink past what reads onto two lines, each at least the floor', () => {
    expect(twoLines('durée de combustion')).toEqual(['durée de', 'combustion'])
    expect(twoLines('tempo di combustione')).toEqual(['tempo di', 'combustione'])
    expect(twoLines('Brenndauer')).toBeNull()
    const { brush, said } = recordingBrush()
    const size = 512
    const long = 'durée de combustion'
    paintFace(brush, size, { look: LOOK, span: 'two-hours', reading: '1:12', word: long })
    expect(said.some(one => one.text === long)).toBe(false)
    const lines = twoLines(long)!
    for (const line of lines) {
      const written = said.find(one => one.text === line)!
      expect(written, line).toBeDefined()
      expect(pixelsOf(written.font)).toBeGreaterThanOrEqual(size * WORD_FLOOR - 1e-9)
    }
  })

  it('drawn small, shows the burn time alone and large: no numerals, no word', () => {
    const full = recordingBrush(), bold = recordingBrush()
    const plan = { look: LOOK, span: 'two-hours', reading: '1:12', word: 'burn time' } as const
    paintFace(full.brush, FACE_SIZE.low, plan)
    paintFace(bold.brush, FACE_SIZE.low, { ...plan, bold: true })
    const texts = bold.said.map(one => one.text)
    expect(texts).toEqual(['1:12'])
    const figure = (said: { text: string; font: string }[]): number => pixelsOf(said.find(one => one.text === '1:12')!.font)
    expect(figure(bold.said)).toBeGreaterThan(figure(full.said) * 1.6)
    // Large enough to read: about a third of the face's radius.
    expect(figure(bold.said)).toBeGreaterThanOrEqual(0.15 * FACE_SIZE.low)
  })

  it('takes every colour from the room\'s look', () => {
    const evening = lookWith(EVENING_LOOK)
    expect(faceTones(evening).face).toBe(evening.plate)
    expect(timepieceTones(evening)).toEqual({ minuteHand: evening.inkLoud, secondHand: evening.nameRed, face: evening.plate })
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
  hitVolume: unknown = null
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
  get source(): unknown { return this.options.source }
  destroy(): void { this.destroyed++ }
}
class BufferImageSource { constructor(readonly options: Record<string, unknown>) {} }
class CanvasSource {
  updated = 0
  constructor(readonly options: Record<string, unknown>) {}
  update(): void { this.updated++ }
}
class Matrix {
  constructor(public a = 1, public b = 0, public c = 0, public d = 1, public tx = 0, public ty = 0) {}
  scale(x: number, y: number): this { this.a *= x; this.d *= y; return this }
}

const lent = {
  pixi: { Texture, BufferImageSource, CanvasSource, Matrix },
  p3d: { Container3D: Node3D, Mesh3D, Geometry3D, PlaneGeometry, Material3D, PhongMaterial, FlatMaterial },
} as unknown as DecorContext

/** The entry's draft, as far as the timepiece reads and writes it. */
function standInDraft(held: Record<string, DecorValue[]> = {}) {
  const words = new Map<string, DecorValue[]>(Object.entries(held))
  const listeners = new Set<(word: string) => void>()
  const tell = (word: string): void => { for (const listener of [...listeners]) listener(word) }
  return {
    words,
    listeners,
    draft: {
      read: (word: string) => words.get(word) ?? [],
      add: (word: string, value: DecorValue) => { words.set(word, [...(words.get(word) ?? []), value]); tell(word) },
      remove: (word: string, value: DecorValue) => { words.set(word, (words.get(word) ?? []).filter(one => one !== value)); tell(word) },
      set: vi.fn((word: string, values: readonly DecorValue[]) => { words.set(word, [...values]); tell(word) }),
      watch: (listener: (word: string) => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
    },
  }
}

type SceneFields = 'anchor' | 'level' | 'tier' | 'calm' | 'look' | 'pixelsPerUnit'

/** The scene handle as far as the timepiece asks. Handed an entry, it lends
 *  that one, as a second room over the same entry does. */
function standInScene(over: Partial<Record<SceneFields, unknown>> = {}, held: Record<string, DecorValue[]> = {}, lentEntry?: ReturnType<typeof standInDraft>) {
  const listeners = new Set<() => void>()
  const fields: Record<string, unknown> = { anchor: 'prop', level: 0, tier: 'low', calm: false, look: LOOK, ...over }
  const keep = vi.fn((_props: Readonly<Record<string, DecorValue>>) => undefined)
  const entry = lentEntry ?? standInDraft(held)
  const scene = {
    version: 4,
    word: 'timepiece',
    get anchor() { return fields['anchor'] },
    get level() { return fields['level'] },
    get tier() { return fields['tier'] },
    get calm() { return fields['calm'] },
    get look() { return fields['look'] },
    get pixelsPerUnit() { return fields['pixelsPerUnit'] },
    t: (key: string) => key,
    ask: () => undefined,
    hold: () => undefined,
    enter: () => false,
    back: () => undefined,
    draft: entry.draft,
    keep,
    resource: async () => null,
    watch: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
  } as unknown as DecorScene
  return {
    scene, keep, entry, listeners,
    change(next: Partial<Record<SceneFields, unknown>>) { Object.assign(fields, next); for (const listener of [...listeners]) listener() },
  }
}

/** A clock that reads what the spec says. */
function standInClock(start = Date.UTC(2026, 11, 11, 19, 0, 0)) {
  let at = start
  return { read: () => at, pass: (ms: number) => { at += ms }, get at() { return at } }
}

const makeWith = (scene?: DecorScene, props?: Partial<TimepieceProps>, clock?: { read(): number }): TimepieceInstance =>
  makeTimepiece(scene ? { ...lent, scene } : lent, { ...decorDefaults(TIMEPIECE_SCHEMA), ...props }, clock ? { clock: () => clock.read() } : {})

/** Every mesh under a node, depth first. */
const meshesOf = (node: unknown): Mesh3D[] => {
  const out: Mesh3D[] = []
  const walk = (at: Node3D): void => { if (at instanceof Mesh3D) out.push(at); for (const child of at.children) walk(child) }
  walk(node as Node3D)
  return out
}
const partOf = (made: TimepieceInstance, part: string): Mesh3D =>
  meshesOf(made.node).find(mesh => mesh.label === `${TIMEPIECE_PART_LABEL}${part}`)!
const press = (made: TimepieceInstance, part: string): unknown => made.tap!(partOf(made, part) as unknown as P.Container3D)
const bodyOf = (made: TimepieceInstance): Node3D => (made.node as unknown as Node3D).children[0]!.children.find(child => child.label === 'journal:timepiece:body')!
const actOf = (made: TimepieceInstance, name: string) => made.acts.find(act => act.key === timepieceActKey(name as 'start'))!

describe('the timepiece, made', () => {
  beforeEach(() => {
    madeThings = []
    // jsdom has canvases and no WebGL: the device is asked, and has nothing optional.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => null) as never)
  })
  afterEach(() => { vi.restoreAllMocks() })

  it('is made, stepped, set to every fixture and back, handled and let go twice, when lent the libraries', () => {
    expect(conformDecor(timepieceDecor, timepieceFixtures, { context: lent })).toEqual([])
    expect(conformDecor(timepieceDecor, timepieceFixtures, { context: { ...lent, scene: standInScene().scene } })).toEqual([])
    expect(conformDecor(timepieceDecor, timepieceFixtures, { context: { ...lent, scene: standInScene({ tier: 'high', anchor: 'shelf' }).scene } })).toEqual([])
  }, 120_000)

  it('starts on a press and keeps nothing on its tile; stops on the next, writing into the entry the minutes its face showed', () => {
    const clock = standInClock()
    const { scene, keep, entry } = standInScene()
    const made = makeWith(scene, {}, clock)
    expect(made.running).toBe(false)
    expect(made.minutes).toBe(0)
    expect(press(made, 'body')).toBeUndefined()
    expect(made.running).toBe(true)
    clock.pass(74.6 * MINUTE)
    made.update(1 / 60, 1)
    expect(made.minutes).toBe(74)
    expect(made.described).toBe('timing, 1:14 so far')
    const shown = made.minutes
    press(made, 'crown')
    expect(made.running).toBe(false)
    expect(entry.draft.set).toHaveBeenLastCalledWith(TIMEPIECE_MINUTES_WORD, [shown])
    expect(made.minutes).toBe(shown)
    expect(made.described).toBe('stopped at 1:14')
    // Nothing of the run reached its tile: no history toggles with the watch.
    expect(keep).not.toHaveBeenCalled()
    made.dispose()
  })

  it('stopped within its first minute, keeps one minute, the least the entry holds', () => {
    const clock = standInClock()
    const { scene, entry } = standInScene()
    const made = makeWith(scene, {}, clock)
    made.start()
    clock.pass(20_000)
    made.stop()
    expect(entry.words.get(TIMEPIECE_MINUTES_WORD)).toEqual([1])
    made.dispose()
  })

  it('started again, runs on from the burn time it showed, gaining nothing on a stop', () => {
    const clock = standInClock()
    const { scene, entry } = standInScene({}, { [TIMEPIECE_MINUTES_WORD]: [40] })
    const made = makeWith(scene, {}, clock)
    expect(made.minutes).toBe(40)
    made.start()
    clock.pass(5 * MINUTE + 50_000)
    made.stop()
    expect(entry.words.get(TIMEPIECE_MINUTES_WORD)).toEqual([45])
    made.start()
    clock.pass(30_000)
    made.update(1 / 60, 1)
    expect(made.minutes).toBe(45)
    made.dispose()
  })

  it('made again in the same room, from what it shows, finds its run going on; in another entry it never does', () => {
    const clock = standInClock()
    const room = standInScene()
    const first = makeWith(room.scene, { span: 'hour' }, clock)
    first.start()
    clock.pass(12 * MINUTE)
    expect(first.showing).toEqual({ span: 'hour' })
    // A context lost: the frame lets it go and makes it again from `showing`.
    const showing = first.showing
    first.dispose()
    const again = makeWith(standInScene({}, {}, room.entry).scene, showing, clock)
    expect(again.running).toBe(true)
    expect(again.minutes).toBe(12)
    expect(again.showing).toEqual({ span: 'hour' })
    // A still cast beside it, over the same entry, shows the same run.
    const still = makeWith(standInScene({}, {}, room.entry).scene, again.showing, clock)
    expect(still.running).toBe(true)
    still.dispose()
    // Another entry: no run, and a stop there writes nothing.
    const elsewhere = standInScene()
    const other = makeWith(elsewhere.scene, {}, clock)
    expect(other.running).toBe(false)
    other.stop()
    expect(elsewhere.entry.draft.set).not.toHaveBeenCalled()
    other.dispose()
    again.stop()
    expect(room.entry.words.get(TIMEPIECE_MINUTES_WORD)).toEqual([12])
    again.dispose()
  })

  it('conforms made again from what it shows, and says it shows what it was set to', () => {
    const made = makeTimepiece(lent, { span: 'hour' })
    expect(made.showing).toEqual({ span: 'hour' })
    made.set({ span: 'two-hours' })
    expect(made.showing).toEqual({ span: 'two-hours' })
    const again = timepieceDecor.make(lent, made.showing)
    expect((again as TimepieceInstance).showing).toEqual(made.showing)
    again.dispose()
    made.dispose()
  })

  it('a run left a day is stale: it shows stopped, at the entry\'s burn time, and writes nothing', () => {
    const clock = standInClock()
    const { scene, entry } = standInScene({}, { [TIMEPIECE_MINUTES_WORD]: [52] })
    const made = makeWith(scene, {}, clock)
    made.reset()
    made.start()
    entry.draft.set.mockClear()
    clock.pass(MINUTES_MOST * MINUTE + 5 * MINUTE)
    made.update(1 / 60, 1)
    expect(made.running).toBe(false)
    expect(made.minutes).toBe(0)
    made.stop()
    expect(entry.draft.set).not.toHaveBeenCalled()
    // Made again over the same entry, nothing of it is found.
    const again = makeWith(standInScene({}, {}, entry).scene, {}, clock)
    expect(again.running).toBe(false)
    again.dispose()
    made.dispose()
  })

  it('while it runs, the entry\'s minutes set from elsewhere end the run, and nothing is written over them', () => {
    const clock = standInClock()
    const { scene, entry } = standInScene()
    const made = makeWith(scene, {}, clock)
    made.start()
    clock.pass(30 * MINUTE)
    // Another entry's burn time arrives in the draft, or another device's.
    entry.draft.set(TIMEPIECE_MINUTES_WORD, [64])
    expect(made.running).toBe(false)
    expect(made.minutes).toBe(64)
    entry.draft.set.mockClear()
    made.stop()
    expect(entry.draft.set).not.toHaveBeenCalled()
    made.dispose()
  })

  it('a burn time chosen on the sheet is the entry\'s minutes, not a second answer beside them', () => {
    const { scene, entry } = standInScene()
    const made = makeWith(scene, {}, standInClock())
    entry.draft.set(TIMEPIECE_WORD, ['burn-90'])
    expect(entry.words.get(TIMEPIECE_MINUTES_WORD)).toEqual([90])
    expect(made.minutes).toBe(90)
    // An entry that holds only the chosen answer reads as its minutes.
    const only = makeWith(standInScene({}, { [TIMEPIECE_WORD]: ['burn-75'] }).scene, {}, standInClock())
    expect(only.minutes).toBe(75)
    only.dispose()
    made.dispose()
  })

  it('hosted by nothing, counts by the frame\'s own time, never the wall clock\'s', () => {
    const at = (wall: number): number => {
      const now = vi.spyOn(Date, 'now').mockReturnValue(wall)
      try {
        const made = timepieceDecor.make(lent, decorDefaults(TIMEPIECE_SCHEMA)) as TimepieceInstance
        made.update(0, 0)
        actOf(made, 'start').run()
        made.update(1 / 60, 150)
        const minutes = made.minutes
        made.dispose()
        return minutes
      } finally { now.mockRestore() }
    }
    expect(at(Date.UTC(2026, 11, 8))).toBe(2)
    expect(at(Date.UTC(2031, 5, 1))).toBe(2)
    expect(frameClock(0)).toBeGreaterThan(0)
    expect(frameClock(2) - frameClock(1)).toBe(1000)
  })

  it('says how it stands, for the page to mirror: at nought, timing, stopped', () => {
    const clock = standInClock()
    const made = makeWith(standInScene().scene, {}, clock)
    expect(made.spoken).toEqual({ title: 'at nought' })
    made.start()
    clock.pass(42 * MINUTE)
    made.update(1 / 60, 1)
    expect(made.spoken).toEqual({ title: 'timing, 0:42 so far' })
    made.stop()
    expect(made.spoken).toEqual({ title: 'stopped at 0:42' })
    expect(made.spoken.title).toBe(made.described)
    made.dispose()
  })

  it('is set back by its pusher, heard across its reach: stopped, the minutes leave the entry; running, it runs again from nought', () => {
    const clock = standInClock()
    const { scene, entry } = standInScene({}, { [TIMEPIECE_MINUTES_WORD]: [52] })
    const made = makeWith(scene, {}, clock)
    const pusher = partOf(made, 'pusher')
    // A press at the edge of its reach lands on it: the reach is its hit volume.
    expect(pusher.hitVolume).toBeInstanceOf(Geometry3D)
    expect((pusher.hitVolume as Geometry3D).arrays).toEqual(pusherReachArrays('low'))
    expect(actOf(made, 'reset').ready!()).toBe(true)
    press(made, 'pusher')
    expect(entry.draft.set).toHaveBeenLastCalledWith(TIMEPIECE_MINUTES_WORD, [])
    expect(made.minutes).toBe(0)
    expect(made.described).toBe('at nought')
    expect(actOf(made, 'reset').ready!()).toBe(false)
    made.start()
    clock.pass(9 * MINUTE)
    made.reset()
    expect(made.running).toBe(true)
    expect(made.minutes).toBe(0)
    made.dispose()
  })

  it('says by name what a press does, and which of it can be done now', () => {
    const made = makeWith(standInScene().scene, {}, standInClock())
    expect(made.acts.map(act => act.key)).toEqual(TIMEPIECE_ACTS.map(timepieceActKey))
    for (const act of made.acts) expect(act.label).toBe(timepieceEnglish(act.key))
    const ready = (): string[] => made.acts.filter(act => act.ready?.() ?? true).map(act => act.key)
    expect(ready()).toEqual([timepieceActKey('start'), timepieceActKey('write')])
    actOf(made, 'start').run()
    expect(ready()).toEqual([timepieceActKey('stop'), timepieceActKey('reset'), timepieceActKey('write')])
    // Writing on the sheet asks the frame to use it, as setting it down there does.
    expect(actOf(made, 'write').run()).toBe('use')
    made.dispose()
    expect(ready()).toEqual([])
  })

  it('offers the sheet the time it measured first, then the burn times most smokes come to', () => {
    const clock = standInClock()
    const before = timepieceChoices()
    expect(before.map(choice => choice.id)).toEqual(BURN_STARTERS.map(burnId))
    expect(before[0]).toEqual({ label: '30 min', id: 'burn-30' })
    const made = makeWith(standInScene({}, { [TIMEPIECE_MINUTES_WORD]: [75] }).scene, {}, clock)
    const after = timepieceChoices()
    expect(after[0]).toEqual({ label: '1 h 15 min', id: 'burn-75' })
    expect(after.filter(choice => choice.id === 'burn-75')).toHaveLength(1)
    made.dispose()
    expect(timepieceChoices()[0]?.id).toBe('burn-30')
  })

  it('shows its stopped hands where the entry\'s burn time is, and follows the entry when it changes', () => {
    const { scene, entry } = standInScene({}, { [TIMEPIECE_MINUTES_WORD]: [30] })
    const made = makeWith(scene, {}, standInClock())
    const minuteHand = meshesOf(made.node).find(mesh => (mesh.material as Made).options['label'] === 'journal:timepiece:hand:minute')!.parent!
    expect(minuteHand.rotation.z).toBeCloseTo(-Math.PI / 2, 6)
    entry.draft.set(TIMEPIECE_MINUTES_WORD, [60])
    expect(made.minutes).toBe(60)
    expect(minuteHand.rotation.z).toBeCloseTo(-Math.PI, 6)
    made.set({ span: 'hour' })
    made.update(1 / 60, 0)
    expect(Math.abs(minuteHand.rotation.z) % (Math.PI * 2)).toBeCloseTo(0, 6)
    made.dispose()
  })

  it('is taken up and let go: it rises and tips toward the viewer, then lies down again', () => {
    const made = makeWith(standInScene().scene, {}, standInClock())
    const body = bodyOf(made)
    made.hovered(true)
    made.update(1 / 60, 1)
    expect(body.position.z).toBeCloseTo(LIFT.hovered, 6)
    made.carried(true)
    made.update(1 / 60, 2)
    expect(body.position.z).toBeCloseTo(LIFT.carried, 6)
    expect(body.rotation.x).toBeCloseTo(-LIFT.tip, 6)
    made.carried(false)
    made.update(1 / 60, 3)
    expect(body.position.z).toBeCloseTo(0, 6)
    expect(body.rotation.x).toBeCloseTo(0, 6)
    made.dispose()
  })

  it('with less motion asked for, every lift and press arrives at once', () => {
    const made = makeWith(standInScene({ calm: true }).scene, {}, standInClock())
    made.carried(true)
    expect(bodyOf(made).position.z).toBeCloseTo(LIFT.carried, 6)
    press(made, 'crown')
    expect(made.running).toBe(true)
    made.dispose()
  })

  it('makes its held shadow the first time it is taken up, light, and thrown once by the kit, never moved again', () => {
    const made = makeWith(standInScene().scene, {}, standInClock())
    const shadowMeshes = (): Mesh3D[] => meshesOf(made.node).filter(mesh => mesh.material instanceof FlatMaterial)
    const lying = shadowMeshes().length
    expect(lying).toBeGreaterThan(0)
    made.hovered(true)
    made.update(1 / 60, 1)
    expect(shadowMeshes().length).toBeGreaterThan(lying)
    const upNode = shadowMeshes().at(-1)!.parent!
    const where = { x: upNode.position.x, y: upNode.position.y }
    made.carried(true)
    made.update(1 / 60, 3)
    // Not thrown a second time by the timepiece: where the kit laid it, it stays.
    expect({ x: upNode.position.x, y: upNode.position.y }).toEqual(where)
    expect(upNode.scale.x).toBe(1)
    // Light, as the photo's held shadow: never more than the look's strongest times its shade.
    for (const mesh of upNode.children as Mesh3D[]) expect((mesh.material as Made).alpha).toBeLessThanOrEqual(0.4 * HELD_SHADOW.shade + 1e-9)
    expect(HELD_SHADOW.lift).toBeLessThan(LIFT.carried)
    made.carried(false)
    made.update(1 / 60, 9)
    expect(upNode.visible).toBe(false)
    made.dispose()
  })

  it('drawn small, shows the burn time alone; grown larger again, the whole dial, without flickering between', () => {
    const shown = standInScene({ pixelsPerUnit: 0 })
    const made = makeWith(shown.scene, {}, standInClock())
    made.update(1 / 60, 1)
    expect(made.bold).toBe(false)
    const perUnit = (across: number): number => across / (CASE.face * 2)
    shown.change({ pixelsPerUnit: perUnit(FACE_BOLD_BELOW.enter - 10) })
    made.update(1 / 60, 2)
    expect(made.bold).toBe(true)
    shown.change({ pixelsPerUnit: perUnit((FACE_BOLD_BELOW.enter + FACE_BOLD_BELOW.leave) / 2) })
    made.update(1 / 60, 3)
    expect(made.bold).toBe(true)
    shown.change({ pixelsPerUnit: perUnit(FACE_BOLD_BELOW.leave + 10) })
    made.update(1 / 60, 4)
    expect(made.bold).toBe(false)
    made.dispose()
  })

  it('paints its dial on its first step, not when it is made', () => {
    const { brush, said } = recordingBrush()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => brush) as never)
    const made = makeWith(standInScene({}, { [TIMEPIECE_MINUTES_WORD]: [72] }).scene, {}, standInClock())
    expect(said).toEqual([])
    made.update(0, 0)
    expect(said.map(one => one.text)).toContain('1:12')
    const painted = said.length
    made.update(1 / 60, 1 / 60)
    expect(said.length).toBe(painted)
    made.dispose()
  })

  it('a value its field refuses changes nothing', () => {
    const made = makeWith(standInScene().scene, {}, standInClock())
    made.set({ span: 'fortnight' as never })
    expect(made.showing).toEqual({ span: 'two-hours' })
    made.set({ span: 'hour', started: 5 } as never)
    expect(made.showing).toEqual({ span: 'hour' })
    expect(made.running).toBe(false)
    made.dispose()
  })

  it('is made again when the room\'s look changes, and lets go of what it made before', () => {
    const shown = standInScene()
    const made = makeWith(shown.scene, {}, standInClock())
    const before = meshesOf(made.node).map(mesh => mesh.geometry)
    shown.change({ look: lookWith(EVENING_LOOK) })
    expect(before.every(geometry => geometry.destroyed === 1)).toBe(true)
    expect(meshesOf(made.node).length).toBe(before.length)
    made.dispose()
    made.dispose()
    expect(madeThings.every(thing => thing.destroyed <= 1)).toBe(true)
    expect(shown.listeners.size).toBe(0)
  })
})

// ── its words ─────────────────────────────────────────────────────────

describe('the timepiece\'s words', () => {
  const locales = shippedLocales(paths.catalogs)

  it('are a sound fragment in the fourteen locales the shell ships', () => {
    expect([...locales].sort()).toEqual(['ar', 'de', 'en', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pt', 'ru', 'tr', 'zh'])
    expect(fragmentProblems(WORDS, locales)).toEqual([])
    expect(Object.keys(WORDS).sort()).toEqual([...locales].sort())
  })

  it('say every key the timepiece uses and nothing more, all under journal.timepiece', () => {
    const used = [
      ...Object.values(TIMEPIECE_KEYS), ...TIMEPIECE_ACTS.map(timepieceActKey), ...TIMEPIECE_SPANS.map(timepieceSpanKey),
      ...Object.values(BURN_KEYS), ...Object.values(STATE_KEYS),
    ].sort()
    expect(Object.keys(WORDS['en']!).sort()).toEqual(used)
    for (const key of used) expect(key.startsWith('journal.timepiece.')).toBe(true)
    // Each locale says its sentences in its own words, not in English.
    for (const locale of locales.filter(locale => locale !== 'en')) {
      for (const key of [TIMEPIECE_KEYS.hint, TIMEPIECE_KEYS.part, ...TIMEPIECE_ACTS.map(timepieceActKey)]) {
        expect(WORDS[locale]![key], `${locale} ${key}`).not.toBe(WORDS['en']![key])
      }
    }
  })

  it('says a burn time and how it stands, in the participant\'s language where the scene has the words', () => {
    expect(burnWords(45)).toBe('45 min')
    expect(burnWords(60)).toBe('1 h')
    expect(burnWords(75)).toBe('1 h 15 min')
    expect(timepieceDescribed({ running: false, minutes: 0 })).toBe('at nought')
    const german = (key: string, params?: Record<string, string | number>): string =>
      (WORDS['de']![key] ?? key).replace(/\{(\w+)\}/g, (_, token: string) => String(params?.[token] ?? ''))
    expect(burnWords(75, german)).toBe('1 Std. 15 Min.')
    expect(timepieceDescribed({ running: true, minutes: 42 }, german)).toBe('läuft, bisher 0:42')
    // Never a bare key.
    expect(timepieceWord(TIMEPIECE_KEYS.label, key => key)).toBe('a timepiece')
  })
})

// ── its bee ───────────────────────────────────────────────────────────

describe('the timepiece\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>

  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })

  afterEach(() => {
    Reflect.deleteProperty(window, 'ioc')
  })

  it('offers the word with its role, and brings the timepiece only when the registry is asked to', async () => {
    await import('./timepiece.drone.js')
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)

    expect(registry.names()).toEqual(['timepiece'])
    expect(registry.roleOf('timepiece')).toBe('prop')
    expect(registry.named('timepiece')).toBeUndefined()

    const [brought] = await registry.load(['timepiece'])
    expect(brought?.name).toBe('timepiece')
    expect(brought?.label).toBe(timepieceDecor.label)
    expect(decorRole(brought!)).toBe('prop')
    expect(registry.named('timepiece')).toBe(brought)
  }, 30_000)

  it('registers itself, and does nothing when pulsed', async () => {
    const bee = await import('./timepiece.drone.js')
    const drone = ioc.get(BEE_KEY) as { pulse(grammar: string): Promise<void>; iocKey: string }
    expect(drone).toBeInstanceOf(bee.TimepieceDecorDrone)
    expect(drone.iocKey).toBe(BEE_KEY)
    const before = [...ioc.services.keys()]
    await drone.pulse('')
    expect([...ioc.services.keys()]).toEqual(before)
  }, 30_000)
})

// ── its directory ─────────────────────────────────────────────────────

describe('the timepiece\'s directory', () => {
  it('has the parts every artifact has, and its words', () => {
    const names = readdirSync(here)
    for (const part of ['timepiece.drone.ts', 'timepiece-decor.ts', 'timepiece.fixtures.ts', 'timepiece.spec.ts', 'words']) expect(names).toContain(part)
    expect(readdirSync(join(here, 'words'))).toEqual(['words.json'])
  })

  it('registers from its bee only, and the bee brings the timepiece\'s code only when it is wanted', () => {
    const bee = readFileSync(join(here, 'timepiece.drone.ts'), 'utf8')
    const atLoad = loadedAtLoad(bee)
    expect(atLoad.sort()).toEqual(['../../kit/decor.js', '@hypercomb/core'])
    expect(bee).toContain('import(\'./timepiece-decor.js\')')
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

  it('never builds a list of flavours: flavours are the wheel\'s', () => {
    for (const path of sourcesHere().filter(path => !path.endsWith('.spec.ts'))) {
      expect(readFileSync(path, 'utf8'), path).not.toMatch(/flavou?r/i)
    }
  })
})
