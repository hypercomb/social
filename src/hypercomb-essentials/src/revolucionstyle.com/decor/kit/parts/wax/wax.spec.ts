// revolucionstyle.com/decor/kit/parts/wax/wax.spec.ts
//
// THE WAX MARK (W3-R05): one mark, described once, in its painted form, its
// puddle, its page form and as its own trait.
//
//   - the description: its fields and defaults; what the die presses (a
//     device wins, initials with no letters press the hexagon); its letters
//   - the painted form: lit toward the key, its emblem in the plate, cut
//     mirrored on a die in brass; clipped to its circle, or bled for a disc;
//     the puddle spread round the face where asked
//   - the puddle: on its back, facing the viewer, its face in the recess
//     inside its rim
//   - the page form: a drawing hidden from assistive tools, its colours the
//     look's roles; the small drop a chosen card wears
//   - the trait: its word, role, schema, still and fixtures; its words in
//     fourteen locales; what it says it painted; it imports no artifact
//
// Making the trait needs a renderer (`conformDecor` with a lent context): the
// journal harness runs that; here conformance looks over what it states.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { conformDecor, decorRole } from '../../decor.js'
import { EVENING_LOOK, LOOK, MATERIAL_TINT, lookWith } from '../../../look/journal-look.js'
import { WAX_OUTLINE, len, lift, role, waxDrop } from '../../../look/surfaces.js'
import { veil } from '../colour-mix.js'
import { findFragments, fragmentProblems, paths, shippedLocales } from '../../../../journal/words/assemble-words.mjs'
import { hexagonCorners } from '../hexagon.js'
import {
  WAX_DIE, WAX_EMBLEMS, WAX_FACE, WAX_HEXAGON_PATHS, WAX_PRESSED, WAX_SCHEMA, WAX_TICK, waxEmblemOf, waxLetters, waxOf, waxSeed,
  type WaxDevice,
} from './wax.js'
import { paintWax, paintWaxFace, paintWaxRelief, waxSpreadEdge } from './wax-paint.js'
import { waxFace, waxFaceHeight, waxFaceRadius, waxPuddle, waxPuddleProfile } from './wax-shape.js'
import { WAX_CLASS, makeWaxArt, waxSpot } from './wax-page.js'
import { WAX_KEYS, WAX_WORD, waxDecor, waxEnglish, waxSpoken } from './wax-decor.js'
import { waxFixtures } from './wax.fixtures.js'
import WORDS from './words/words.json'

const here = dirname(fileURLToPath(import.meta.url))
const english = (WORDS as Record<string, Record<string, string>>)['en']!

/** A device as a seal's data file declares one: a dot and a filled path. */
const CUP: WaxDevice = [{ dot: [50, 40, 6] }, { path: 'M36 50 L64 50 L58 66 L42 66 Z' }]

// ── a brush that writes down what it is asked ─────────────────────────

interface Call { readonly name: string; readonly args: readonly unknown[]; readonly fill: unknown; readonly stroke: unknown }
interface Stop { readonly at: number; readonly colour: string }
function recorder(): { ctx: CanvasRenderingContext2D; calls: Call[]; gradients: Stop[][] } {
  const calls: Call[] = []
  const gradients: Stop[][] = []
  const state: Record<string, unknown> = { fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', filter: 'none' }
  const ctx = new Proxy(state, {
    get(target, key: string) {
      if (key in target) return target[key]
      if (key === 'createRadialGradient' || key === 'createLinearGradient') {
        return (...args: unknown[]) => {
          const stops: Stop[] = []
          gradients.push(stops)
          calls.push({ name: key, args, fill: target['fillStyle'], stroke: target['strokeStyle'] })
          return { addColorStop: (at: number, colour: string) => { stops.push({ at, colour }) } }
        }
      }
      return (...args: unknown[]) => { calls.push({ name: key, args, fill: target['fillStyle'], stroke: target['strokeStyle'] }) }
    },
    set(target, key: string, value) { target[key] = value; return true },
  }) as unknown as CanvasRenderingContext2D
  return { ctx, calls, gradients }
}

// ── the description ───────────────────────────────────────────────────

describe('the wax mark, described once', () => {
  it('is typed fields only, every one with its default', () => {
    expect(Object.keys(WAX_SCHEMA).sort()).toEqual(['beads', 'emblem', 'initials', 'pressed'])
    expect(WAX_EMBLEMS).toEqual(['hexagon', 'initials', 'tick', 'none'])
    expect(WAX_PRESSED).toEqual(['fresh', 'set'])
    expect(waxOf()).toEqual({ emblem: 'hexagon', initials: '', beads: true, pressed: 'set' })
    expect(waxOf({ device: [] })).not.toHaveProperty('device')
    expect(waxOf({ device: CUP }).device).toBe(CUP)
  })

  it('presses its device where it has one, its initials where it has letters, else the hexagon', () => {
    expect(waxEmblemOf({})).toBe('hexagon')
    expect(waxEmblemOf({ emblem: 'initials', initials: 'JW' })).toBe('initials')
    expect(waxEmblemOf({ emblem: 'initials', initials: '  ' })).toBe('hexagon')
    expect(waxEmblemOf({ emblem: 'tick' })).toBe('tick')
    expect(waxEmblemOf({ emblem: 'none' })).toBe('none')
    expect(waxEmblemOf({ emblem: 'tick', device: CUP })).toBe('device')
  })

  it('carries at most three letters, and runs the same for the same word', () => {
    expect(waxLetters(' j w ')).toBe('jw')
    expect(waxLetters('ABCD')).toBe('ABC')
    expect(waxLetters('珈琲豆焙')).toBe('珈琲豆')
    expect(waxSeed('flavour')).toBe(waxSeed('flavour'))
    expect(waxSeed('flavour')).not.toBe(waxSeed('strength'))
    expect(waxSeed('x'.repeat(200))).toBeLessThan(997)
  })

  it('cuts the house\'s hexagon from the kit\'s one hexagon, and keeps the tick and the beads inside the rim', () => {
    const [x, y] = hexagonCorners(50, 50, 11)[0]!
    expect(WAX_HEXAGON_PATHS.middle.startsWith(`M${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100}`)).toBe(true)
    expect(WAX_HEXAGON_PATHS.ring.match(/Z/g)).toHaveLength(2)
    expect(WAX_DIE.beads + WAX_DIE.bead).toBeLessThan(WAX_DIE.rim)
    expect(WAX_TICK[0]).toMatchObject({ path: 'M30 52 L44 66 L71 35' })
  })
})

// ── the painted form ──────────────────────────────────────────────────

describe('the painted form', () => {
  it('lights its wax toward the key, never toward the paper, in daylight and in the evening', () => {
    for (const look of [LOOK, lookWith(EVENING_LOOK)]) {
      const { ctx, gradients } = recorder()
      paintWaxFace(ctx, 128, {}, { look })
      const lit = gradients[0]!
      expect(lit[1]!.colour).toBe(look.nameRed)
      // The crown is the name red lifted toward the key: lighter than the body, in both looks.
      const light = (hex: string): number => [1, 3, 5].reduce((sum, at) => sum + parseInt(hex.slice(at, at + 2), 16), 0)
      expect(light(lit[0]!.colour)).toBeGreaterThan(light(look.nameRed))
      expect(light(lit[2]!.colour)).toBeLessThan(light(look.nameRed))
    }
  })

  it('picks its emblem out in the plate, its ring in the wax, and lays the clear corners of a face', () => {
    const { ctx, calls } = recorder()
    paintWaxFace(ctx, 128, {}, { look: LOOK })
    expect(calls[0]!.name).toBe('clearRect')
    expect(calls.some(call => call.name === 'clip')).toBe(true)
    // The hexagon's middle is filled in the plate.
    expect(calls.some(call => call.name === 'fill' && call.fill === LOOK.plate)).toBe(true)
    // Thirty beads, three times over (shade, light, the ring itself).
    expect(calls.filter(call => call.name === 'arc' && call.args[2] === WAX_DIE.bead)).toHaveLength(WAX_DIE.count * 3)
  })

  it('bleeds the lit wax to its corners for a disc, and clips nothing', () => {
    const { ctx, calls } = recorder()
    paintWaxFace(ctx, 96, {}, { edge: 'bleed' })
    expect(calls.some(call => call.name === 'clip')).toBe(false)
    expect(calls.find(call => call.name === 'fillRect')!.args).toEqual([0, 0, 96, 96])
  })

  it('cuts a die\'s marks mirrored, raised in the brass\'s bright, on the brass', () => {
    const { ctx, calls, gradients } = recorder()
    paintWaxFace(ctx, 64, { emblem: 'initials', initials: 'JW' }, { as: 'die', mirrored: true, edge: 'bleed' })
    expect(gradients[0]![1]!.colour).toBe(MATERIAL_TINT.brass.shade)
    expect(calls.some(call => call.name === 'scale' && call.args[0] === -1)).toBe(true)
    const text = calls.filter(call => call.name === 'fillText')
    expect(text.map(call => call.args[0])).toEqual(['JW', 'JW', 'JW'])
    expect(text[2]!.fill).toBe(MATERIAL_TINT.brass.bright)
  })

  it('presses a tick with no beads, and draws a device it is handed', () => {
    const tick = recorder()
    paintWax(tick.ctx, 20, 20, 10, { emblem: 'tick', beads: false })
    expect(tick.calls.filter(call => call.name === 'arc' && call.args[2] === WAX_DIE.bead)).toHaveLength(0)
    expect(tick.calls.filter(call => call.name === 'lineTo').length).toBeGreaterThanOrEqual(2)
    const cup = recorder()
    paintWax(cup.ctx, 20, 20, 10, { device: CUP })
    expect(cup.calls.some(call => call.name === 'arc' && call.args[0] === 50 && call.args[2] === 6)).toBe(true)
  })

  it('spreads its puddle round the face where asked, its edge uneven and within its circle', () => {
    const { ctx, calls } = recorder()
    paintWax(ctx, 50, 50, 40, {}, { spread: true, seed: 3 })
    const edge = waxSpreadEdge(50, 50, 40, 3)
    expect(edge).toHaveLength(48)
    const reach = edge.map(([x, y]) => Math.hypot(x - 50, y - 50))
    for (const r of reach) expect(r).toBeLessThanOrEqual(40.001)
    expect(Math.max(...reach) - Math.min(...reach)).toBeGreaterThan(0.5)
    // The face is clipped to its own circle, inside the puddle.
    expect(calls.some(call => call.name === 'arc' && Math.abs((call.args[2] as number) - 40 * WAX_FACE) < 1e-9)).toBe(true)
  })

  it('shines at its crown fresh, and shows more clouds set', () => {
    const fresh = recorder()
    paintWaxFace(fresh.ctx, 128, { pressed: 'fresh' })
    const set = recorder()
    paintWaxFace(set.ctx, 128, { pressed: 'set' })
    expect(set.gradients.length).toBeGreaterThan(fresh.gradients.length)
    expect(fresh.gradients.at(-1)!.map(stop => stop.at)).toEqual([0, 1])
  })

  it('gives no relief where a canvas cannot be read, and paints nothing for no circle', () => {
    expect(() => paintWaxRelief(16)).not.toThrow()
    const { ctx, calls } = recorder()
    paintWax(ctx, 0, 0, 0)
    expect(calls).toHaveLength(0)
  })
})

// ── the puddle ────────────────────────────────────────────────────────

describe('the puddle', () => {
  it('lies on its back and faces the viewer, its edge spread past the die', () => {
    const puddle = waxPuddle({ radius: 1, thick: 0.28, seed: 4, turns: 24 })
    let zMin = Infinity, zMax = -Infinity, reach = 0
    for (let k = 0; k < puddle.positions.length; k += 3) {
      zMin = Math.min(zMin, puddle.positions[k + 2]!)
      zMax = Math.max(zMax, puddle.positions[k + 2]!)
      reach = Math.max(reach, Math.hypot(puddle.positions[k]!, puddle.positions[k + 1]!))
    }
    expect(zMin).toBeCloseTo(0, 6)
    expect(zMax).toBeCloseTo(0.28, 6)
    expect(reach).toBeGreaterThan(1)
    expect(reach).toBeLessThan(1.08)
    // The last ring is the face's recess, closed to a point on its axis: it faces the viewer.
    const last = puddle.normals.length - 3
    expect(puddle.normals[last + 2]!).toBeCloseTo(1, 6)
  })

  it('sets its face in the recess, below its rim and inside it', () => {
    const options = { radius: 0.57, thick: 0.14, face: 0.84 }
    const profile = waxPuddleProfile(options)
    const rim = profile.filter(ring => ring.x === 0.14)
    expect(rim.length).toBe(2)
    expect(rim[0]!.r).toBeGreaterThan(0.84)
    expect(waxFaceHeight(options)).toBeLessThan(0.14)
    expect(waxFaceHeight(options)).toBeGreaterThan(profile.at(-1)!.x)
    expect(waxFaceRadius(options)).toBeCloseTo(0.57 * 0.84, 9)
    const face = waxFace(options)
    expect(face.positions[2]).toBeCloseTo(waxFaceHeight(options), 6)
    expect(face.positions[3]! - face.positions[0]!).toBeCloseTo(2 * 0.57 * 0.84, 6)
    expect([...face.normals.filter((_, i) => i % 3 === 2)]).toEqual([1, 1, 1, 1])
  })
})

// ── the page form ─────────────────────────────────────────────────────

describe('the page form', () => {
  it('is a drawing hidden from assistive tools, never focused, of its class and its emblem', () => {
    const art = makeWaxArt({}, { className: 'hc-jflat-seal-art' })
    expect(art.getAttribute('class')).toBe(`${WAX_CLASS} hc-jflat-seal-art`)
    expect(art.getAttribute('aria-hidden')).toBe('true')
    expect(art.getAttribute('focusable')).toBe('false')
    expect(art.dataset['emblem']).toBe('hexagon')
    expect(art.querySelectorAll('[data-hexagon]').length).toBeGreaterThan(0)
  })

  it('draws the initials, a tick, a device, or the bare wax', () => {
    expect(makeWaxArt({ emblem: 'initials', initials: 'JW' }).querySelector('text')?.textContent).toBe('JW')
    expect([...makeWaxArt({ emblem: 'tick' }).querySelectorAll('path')].some(path => path.getAttribute('d') === (WAX_TICK[0] as { path: string }).path)).toBe(true)
    expect(makeWaxArt({ device: CUP }).dataset['emblem']).toBe('device')
    const bare = makeWaxArt({ emblem: 'none', beads: false })
    expect(bare.querySelectorAll('path, text').length).toBe(0)
  })

  it('spreads its puddle where asked, and each drawing lights itself by a gradient of its own', () => {
    const one = makeWaxArt({}, { spread: true })
    const two = makeWaxArt({ pressed: 'fresh' })
    expect(one.querySelector(`.${WAX_CLASS}-spread`)).not.toBeNull()
    expect(two.querySelector(`.${WAX_CLASS}-spread`)).toBeNull()
    const ids = [...one.querySelectorAll('radialGradient'), ...two.querySelectorAll('radialGradient')].map(one => one.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(two.querySelectorAll('radialGradient')).toHaveLength(2)
  })

  it('paints in the look\'s roles through the scene\'s variables', () => {
    const art = makeWaxArt({ pressed: 'fresh' }, { spread: true }).outerHTML
    expect(art).toMatch(/var\(--journal-name-red/)
    expect(art).toMatch(/var\(--journal-plate/)
    expect(art).toMatch(/var\(--journal-light-key/)
  })

  it('makes an element a small drop of wax: the look\'s drop, in its pressed outline, ringed, in the plate', () => {
    const spot = waxSpot(1.625)
    expect(spot).toContain(`border-radius:${WAX_OUTLINE}`)
    expect(spot).toContain(`background-image:${waxDrop('seal')}`)
    expect(spot).toContain('width:1.625rem')
    expect(waxSpot(1.25, 'drop')).toContain(waxDrop('drop'))
  })

  it('is, declaration for declaration, the tick a chosen card wore by hand (so the card adopts it with no change)', () => {
    const byHand = `width:${len(1.625)};height:${len(1.625)};border-radius:${WAX_OUTLINE};background-image:${waxDrop('seal')};box-shadow:0 0 0 ${len(0.125)} ${veil(role('nameRed'), 35)},${lift('contact')};color:${role('plate')}`
    expect(waxSpot(1.625)).toBe(byHand)
  })
})

// ── the trait ─────────────────────────────────────────────────────────

describe('the trait', () => {
  it('states its word, its role, its schema and its still, and conforms with its fixtures', () => {
    expect(waxDecor.name).toBe(WAX_WORD)
    expect(WAX_WORD).toBe('wax')
    expect(waxDecor.role).toBe('prop')
    expect(decorRole(waxDecor)).toBe('prop')
    expect(waxDecor.schema).toBe(WAX_SCHEMA)
    expect(waxDecor.still).toEqual({ at: 0 })
    expect(waxDecor.aspect).toBeUndefined()
    expect(conformDecor(waxDecor, waxFixtures)).toEqual([])
    for (const field of Object.keys(WAX_SCHEMA)) {
      expect(waxFixtures.some(fixture => fixture.props && field in fixture.props), field).toBe(true)
    }
  })

  it('reads in its own words, by its keys', () => {
    expect(waxDecor.label).toBe('a wax seal')
    expect(waxDecor.labelKey).toBe(WAX_KEYS.label)
    expect(waxDecor.hint).toBe(waxEnglish(WAX_KEYS.hint))
    expect(waxDecor.hintKey).toBe(WAX_KEYS.hint)
  })

  it('says the initials its die carries, else what it is', () => {
    const said = (letters: string): string => `pressed with ${letters}`
    expect(waxSpoken({ emblem: 'initials', initials: 'jw' }, 'a wax seal', said)).toEqual({ title: 'pressed with jw' })
    expect(waxSpoken({ emblem: 'initials', initials: '' }, 'a wax seal', said)).toEqual({ title: 'a wax seal' })
    expect(waxSpoken({ emblem: 'hexagon', initials: 'jw' }, 'a wax seal', said)).toEqual({ title: 'a wax seal' })
  })

  it('registers its word as a prop and brings its code only when it is wanted', () => {
    const drone = readFileSync(join(here, 'wax.drone.ts'), 'utf8')
    expect(drone).toMatch(/name: 'wax',\s*role: 'prop',\s*load: async \(\) => \(await import\('\.\/wax-decor\.js'\)\)\.waxDecor/)
    expect(drone).not.toMatch(/^import .*wax-decor/m)
  })

  it('writes no colour of its own, and imports no artifact', () => {
    for (const name of ['wax.ts', 'wax-paint.ts', 'wax-shape.ts', 'wax-page.ts', 'wax-decor.ts', 'wax.drone.ts', 'wax.fixtures.ts']) {
      const source = readFileSync(join(here, name), 'utf8')
      expect(source, name).not.toMatch(/#[0-9a-f]{3,8}\b/i)
      expect(source, name).not.toMatch(/\b(?:rgba?|hsla?)\(\s*\d/i)
      expect(source, name).not.toMatch(/\b0x[0-9a-f]{6}\b/i)
      expect(source, name).not.toMatch(/from '[^']*\/artifacts\//)
    }
  })
})

describe('the words', () => {
  it('is a sound fragment in every locale the shell ships, and names no key another fragment names', () => {
    const fragment = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8'))
    const locales = shippedLocales(paths.catalogs)
    expect(locales).toHaveLength(14)
    expect(fragmentProblems(fragment, locales)).toEqual([])
    const mine = Object.keys(english)
    expect(new Set(mine)).toEqual(new Set(Object.values(WAX_KEYS)))
    const elsewhere = findFragments(paths.domain).filter(({ where }) => !where.endsWith('kit/parts/wax/words/words.json'))
    expect(elsewhere.length).toBeGreaterThan(0)
    for (const { fragment: other } of elsewhere) {
      const theirs = Object.keys((other as { en?: Record<string, string> } | undefined)?.en ?? {})
      expect(theirs.filter(key => mine.includes(key))).toEqual([])
    }
  })

  it('is each locale\'s own words, every one keeping its {letters}', () => {
    for (const [locale, table] of Object.entries(WORDS as Record<string, Record<string, string>>)) {
      expect(table[WAX_KEYS.initials], locale).toContain('{letters}')
      if (locale === 'en') continue
      for (const key of Object.values(WAX_KEYS)) expect(table[key], `${locale} ${key}`).not.toBe(english[key])
    }
  })
})
