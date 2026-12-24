// revolucionstyle.com/decor/artifacts/glass/glass.spec.ts
//
// THE GLASS, AS AN ARTIFACT DIRECTORY (W2-07, plan 5.1, 9.2). It states what
// the contract asks (a role, a schema, a still, an aspect, fixtures) and
// conforms; it answers to the word `pairing` as a prop, so it stands in
// place of the pairing seal once brought and the seal stands again where it
// cannot be (CT1); what it offers is the pairing's own starter list, read by
// its catalog labels and kept by id (CT6); it shows the drink the entry
// holds, poured in the glass that drink is served in; its colours are the
// look's; its shapes keep the budget and hold what they hold inside their
// walls; its words are a sound fragment in every locale; its bee offers the
// word and brings the glass only when asked; and nothing in the directory
// reaches into another artifact or holds a colour of its own.
//
// AND IT IS MADE AND HANDLED, with a lent library that only writes down what
// it was asked: it conforms; waiting on the shelf it tips nearly onto its
// side, is measured by itself, draws its silhouette deeper and its base
// denser, is found there even when a frame stands it there without saying so
// (a still's second cast), and rights itself when taken down; a drink shows its
// side through the wall, its own top with a meniscus and the window's glint,
// ice of its own and a heavy base; a press asks to be used and lifts it once; it
// lifts under the pointer and higher in the hand, and the shadows it casts
// off the desk are painted the first time it is lifted; an answer the scene
// adds under its word and removes again is poured and let go; told of a drink it pours
// it, from the floor to its level, hugging the wall; less motion makes every
// move arrive at once; words of the participant's own leave it as its tile
// sets it; a change of look or tier makes it again; and letting it go twice
// is safe. What it looks like is proved by stills (the W2-07 report), not here.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import type * as P from '@pixi/3d'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DECOR_REGISTRY_KEY, DecorRegistry, conformDecor, decorDefaults, decorProps, decorRole,
  type DecorArtifact, type DecorContext, type DecorValue,
} from '../../kit/decor.js'
import type { DecorScene } from '../../kit/scene.js'
import { EVENING_LOOK, LOOK, MATERIAL_TINT, MOTION, deepen, lookWith, mix, toNumber } from '../../look/journal-look.js'
import { MATERIAL_PRESETS } from '../../look/materials.js'
import { findFragments, fragmentProblems, gather, paths, shippedLocales, type Words } from '../../../journal/words/assemble-words.mjs'
import { choiceGroupKey, choiceLabelKey } from '../../../journal/choices/choice-list.js'
import {
  BASE_ALPHA, CLINK, GLASS_DRINK_OPTIONS, GLASS_PART_LABEL, GLASS_POSES, GLASS_REST, GLASS_SCHEMA, GLASS_VESSEL_OPTIONS, GLASS_WAITING_PITCH, GLINT_ALPHA,
  ICE_ALPHA, POUR_TIME, WATER_ALPHA, baseTone, glassDecor, glassExtent, glassShown, glassTones, iceTone, makeGlass, type GlassInstance, type GlassProps,
} from './glass-decor.js'
import {
  EMPTY_VESSEL, GLASS_ROOM, GLASS_SEGMENTS, GLASS_VESSELS, LIQUID_INSET, MENISCUS, PAIRING_DRINKS, POURS, SURFACE_DISC, VESSELS,
  baseSlab, floorOf, footOf, glassOutline, headOutline, heightOf, iceCube, icePlaces, insideAt, levelOf, liquidAt, liquidEdge, liquidOutline,
  outlinesOf, rimBead, triangles, turned, widestOf, type Ring, type VesselShape,
} from './glass-shape.js'
import { glassFixtures } from './glass.fixtures.js'
import {
  GLASS_ASPECT, GLASS_KEYS, GLASS_NAME, PAIRING_STARTER, followPairing, glassEnglish, glassWord, pairingAnswers, pairingHeld, pairingOf, pairingStarter,
} from './glass-words.js'

const here = dirname(fileURLToPath(import.meta.url))
const ARTIFACTS = resolve(here, '..')
const DOMAIN = resolve(ARTIFACTS, '..', '..')
const BEE_KEY = '@revolucionstyle.com/GlassDecorDrone'

/** CT10: what one artifact may draw. */
const TRIANGLE_BUDGET = 20_000

const WORDS = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as Words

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

/** How far out the outside is at a height, along its outline as turned. */
function outsideAt(shape: VesselShape, h: number): number {
  const up = outlinesOf(shape).outside
  for (let i = 1; i < up.length; i++) {
    const a = up[i - 1]!, b = up[i]!
    if (h >= Math.min(a.h, b.h) && h <= Math.max(a.h, b.h)) return b.h === a.h ? Math.max(a.r, b.r) : a.r + ((b.r - a.r) * (h - a.h)) / (b.h - a.h)
  }
  return up[up.length - 1]!.r
}

// ── what it states ────────────────────────────────────────────────────

describe('the glass', () => {
  it('offers one place, for the drink itself: all of the glass, a little nearer than it stands (D-57)', () => {
    const made = makeGlass(lent, { ...decorDefaults(GLASS_SCHEMA) } as GlassProps)
    expect(Object.keys(made.places!)).toEqual([GLASS_NAME])
    const { at, across } = made.places![GLASS_NAME]!
    expect(at).toEqual({ x: 0, y: 0, z: 0 })
    expect(across).toBeGreaterThan(made.extent.x)
    expect(across).toBeLessThan(Math.max(made.extent.x, made.extent.y) * 1.5)
    made.dispose()
  })

  it('answers to the word `pairing` as a prop, states its schema, its still and its aspect, and conforms with its fixtures', () => {
    expect(glassDecor.name).toBe('pairing')
    expect(GLASS_NAME).toBe('pairing')
    expect(glassDecor.role).toBe('prop')
    expect(decorRole(glassDecor)).toBe('prop')
    expect(Object.keys(glassDecor.schema).sort()).toEqual(['drink', 'vessel'])
    expect(decorDefaults(GLASS_SCHEMA)).toEqual({ drink: 'none', vessel: 'poured' })
    expect(glassDecor.still).toEqual({ at: 1 })
    expect(glassDecor.depth).toBeUndefined()
    expect(glassDecor.aspect).toBe(GLASS_ASPECT)
    expect(glassDecor.aspect.part).toBe('Pairing')
    expect(glassDecor.aspect.partKey).toBe(GLASS_KEYS.part)
    expect(glassDecor.aspect.names).toBeUndefined()
    expect(conformDecor(glassDecor, glassFixtures)).toEqual([])
  })

  it('can hold nothing or any drink of the pairing\'s list, and be any glass or the one its drink is served in', () => {
    expect([...GLASS_SCHEMA.drink.options]).toEqual(['none', ...PAIRING_DRINKS])
    expect([...GLASS_SCHEMA.vessel.options]).toEqual(['poured', ...GLASS_VESSELS])
    expect(GLASS_DRINK_OPTIONS).toBe(GLASS_SCHEMA.drink.options)
    expect(GLASS_VESSEL_OPTIONS).toBe(GLASS_SCHEMA.vessel.options)
  })

  it('shows every drink and every glass among its fixtures', () => {
    const shown = glassFixtures.map(fixture => glassShown({ ...decorDefaults(GLASS_SCHEMA), ...fixture.props } as GlassProps))
    expect([...new Set(shown.map(one => one.drink))].sort()).toEqual([...GLASS_DRINK_OPTIONS].sort())
    expect([...new Set(shown.map(one => one.vessel))].sort()).toEqual([...GLASS_VESSELS].sort())
  })

  it('stands upright, seen from a little in front of straight above, and never sways on its own', () => {
    expect(GLASS_REST).toEqual({ yaw: 0, pitch: -0.45, sway: 0 })
    // Waiting on the shelf it tips nearly onto its side, so its outline reads as a glass at a seal's size.
    expect(GLASS_WAITING_PITCH).toBe(-1.3)
    expect(Math.abs(GLASS_WAITING_PITCH)).toBeGreaterThan(Math.abs(GLASS_REST.pitch))
    // Past the tip at which the empty glass stands tallest on screen, short of quite onto its side: its rim still shows.
    const empty = VESSELS[EMPTY_VESSEL]
    expect(Math.abs(GLASS_WAITING_PITCH)).toBeGreaterThan(Math.atan2(heightOf(empty), 2 * widestOf(empty)))
    expect(Math.abs(GLASS_WAITING_PITCH)).toBeLessThan(Math.PI / 2 - 0.2)
  })

  it('is called and explained by its own keys, in its own English', () => {
    expect(glassDecor.labelKey).toBe(GLASS_KEYS.label)
    expect(glassDecor.hintKey).toBe(GLASS_KEYS.hint)
    expect(glassDecor.label).toBe('a glass')
    expect(glassDecor.hint).toBe(glassEnglish(GLASS_KEYS.hint))
    // It titles the drawer the glass opens: a short question, not help text.
    expect(glassDecor.hint).toBe('What did you drink with it?')
  })

  it('as it comes is an empty rocks glass, waiting; told a drink, the glass that drink is served in; a glass chosen on its tile stands whatever is poured', () => {
    expect(glassShown({ drink: 'none', vessel: 'poured' })).toEqual({ drink: 'none', vessel: EMPTY_VESSEL })
    expect(EMPTY_VESSEL).toBe('tumbler')
    for (const drink of PAIRING_DRINKS) expect(glassShown({ drink, vessel: 'poured' })).toEqual({ drink, vessel: POURS[drink].vessel })
    // What the entry holds comes before the tile's own drink.
    expect(glassShown({ drink: 'rum', vessel: 'poured' }, 'wine')).toEqual({ drink: 'wine', vessel: 'stem' })
    expect(glassShown({ drink: 'none', vessel: 'highball' }, 'whiskey')).toEqual({ drink: 'whiskey', vessel: 'highball' })
    expect(POURS.whiskey.vessel).toBe('tumbler')
    expect(POURS.wine.vessel).toBe('stem')
    expect(POURS.beer.vessel).toBe('pint')
    expect(POURS.cognac.vessel).toBe('snifter')
  })
})

// ── what it offers ────────────────────────────────────────────────────

describe('what the glass offers', () => {
  it('is the pairing\'s own starter list, sound, and the glass can pour every answer in it and no other', () => {
    expect(PAIRING_STARTER.word).toBe('pairing')
    expect(PAIRING_STARTER.values.map(value => value.id)).toEqual([...PAIRING_DRINKS])
    expect(Object.keys(POURS).sort()).toEqual([...PAIRING_DRINKS].sort())
    // Every answer has its family.
    expect(PAIRING_STARTER.values.every(value => typeof value.group === 'string')).toBe(true)
    // A list that is not one is refused whole, never shown half.
    expect(() => pairingStarter({ kind: 'choice-list', word: 'pairing', values: [{ id: 'Not An Id' }] })).toThrow()
    expect(() => pairingStarter({ kind: 'choice-list', word: 'cut', values: [{ id: 'straight' }] })).toThrow()
  })

  it('offers each answer by its catalog label, with its id and its family, in English where nobody has the words', () => {
    const answers = pairingAnswers()
    expect(answers.map(answer => answer.id)).toEqual([...PAIRING_DRINKS])
    expect(answers[0]).toEqual({ label: 'Whiskey', id: 'whiskey', group: 'Spirits' })
    expect(answers.find(answer => answer.id === 'coffee')).toEqual({ label: 'Coffee', id: 'coffee', group: 'Coffee and tea' })
    // The aspect asks it afresh each time, so its labels are in the hive's language then.
    expect(GLASS_ASPECT.choices()).toEqual(answers)
    // In a language the scene has the words for.
    const japanese = (key: string): string => WORDS['ja']![key] ?? key
    expect(pairingAnswers(PAIRING_STARTER, japanese)[5]).toEqual({ label: 'ワイン', id: 'wine', group: 'ワインとビール' })
  })

  it('reads an answer by its id, a spelling of it, or its label in this language or in English; words of the participant\'s own are no answer', () => {
    expect(pairingOf('whiskey')).toBe('whiskey')
    expect(pairingOf('Whisky')).toBe('whiskey')
    expect(pairingOf('Scotch whisky')).toBe('scotch')
    expect(pairingOf('Hot chocolate')).toBeUndefined()
    expect(pairingOf('  Coffee ')).toBe('coffee')
    expect(pairingOf('Mezcal with orange')).toBeUndefined()
    expect(pairingOf('')).toBeUndefined()
    expect(pairingOf(12)).toBeUndefined()
    const japanese = (key: string): string => WORDS['ja']![key] ?? key
    expect(pairingOf('ワイン', PAIRING_STARTER, japanese)).toBe('wine')
    const spanish = (key: string): string => WORDS['es']![key] ?? key
    expect(pairingOf('Cerveza', PAIRING_STARTER, spanish)).toBe('beer')
    // The last answer held is the one shown.
    expect(pairingHeld(['coffee', 'wine'])).toBe('wine')
    expect(pairingHeld(['wine', 'my own words'])).toBeUndefined()
    expect(pairingHeld(['wine', 3, ''])).toBe('wine')
    expect(pairingHeld([])).toBeUndefined()
  })

  it('follows what the entry holds under its word: at once, again on a change to that word only, and not after it stops', () => {
    const listeners = new Set<(word: string) => void>()
    const entry = new Map<string, DecorValue[]>([['pairing', ['Rum']]])
    const scene = {
      t: (key: string) => key,
      draft: {
        read: (word: string) => entry.get(word) ?? [],
        watch: (listener: (word: string) => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
      },
    } as unknown as DecorScene
    const told: (string | undefined)[] = []
    const stop = followPairing(scene, drink => { told.push(drink) })
    expect(told).toEqual(['rum'])
    entry.set('flavour', ['cedar'])
    for (const listener of [...listeners]) listener('flavour')
    expect(told).toEqual(['rum'])
    entry.set('pairing', ['Rum', 'espresso'])
    for (const listener of [...listeners]) listener('pairing')
    expect(told).toEqual(['rum', 'espresso'])
    entry.set('pairing', [])
    for (const listener of [...listeners]) listener('pairing')
    expect(told).toEqual(['rum', 'espresso', undefined])
    stop()
    stop()
    expect(listeners.size).toBe(0)
    // Nothing to follow without a scene, or one that lends no draft.
    const nothing: unknown[] = []
    followPairing(undefined, drink => { nothing.push(drink) })()
    followPairing({ t: (key: string) => key } as unknown as DecorScene, drink => { nothing.push(drink) })()
    expect(nothing).toEqual([])
  })
})

// ── its colours ───────────────────────────────────────────────────────

describe('the glass\'s colours', () => {
  it('pours every drink in its own colour, each mixed from the look\'s tints', () => {
    const tones = PAIRING_DRINKS.map(drink => glassTones(LOOK, drink).drink)
    for (const tone of tones) expect(tone).toMatch(/^#[0-9a-f]{6}$/)
    expect(new Set(tones).size).toBe(tones.length)
    const { glass, brass, leather, ink } = MATERIAL_TINT
    // Its top, seen from above, deep; its side, seen through the wall, lighter: whiskey deep amber over gold.
    expect(glassTones(LOOK, 'whiskey').drink).toBe(deepen(mix(glass.pour, leather.tan, 0.2), 0.28, LOOK))
    expect(glassTones(LOOK, 'whiskey').body).toBe(mix(glass.pour, brass.bright, 0.12))
    expect(glassTones(LOOK, 'wine').body).toBe(deepen(ink.oxblood, 0.08, LOOK))
    expect(glassTones(LOOK, 'water').drink).toBe(mix(glass.tint, glass.rim, 0.45))
    const bodies = PAIRING_DRINKS.map(drink => glassTones(LOOK, drink).body)
    expect(new Set(bodies).size).toBe(bodies.length)
    const rgb = (hex: string): [number, number, number] => { const n = toNumber(hex); return [n >> 16 & 255, n >> 8 & 255, n & 255] }
    const light = (hex: string): number => rgb(hex).reduce((sum, one) => sum + one, 0)
    // Through the veil of the wall: wine garnet (red well over green and blue), beer gold (warm, never olive).
    const [wr, wg, wb] = rgb(glassTones(LOOK, 'wine').body)
    expect(wr).toBeGreaterThan(3 * Math.max(wg, wb))
    const [br, bg, bb] = rgb(glassTones(LOOK, 'beer').body)
    expect(br).toBeGreaterThan(bg)
    expect(bg).toBeGreaterThan(bb * 2)
    // Its meniscus catches the light where it climbs the wall; water's is the line that tells it from an empty glass.
    for (const drink of PAIRING_DRINKS.filter(each => !POURS[each].clear)) {
      expect(light(glassTones(LOOK, drink).edge), drink).toBeGreaterThan(light(glassTones(LOOK, drink).body))
    }
    expect(light(glassTones(LOOK, 'water').edge)).toBeLessThan(light(glassTones(LOOK, 'water').body))
    // A head is lighter than the drink under it, and beer's is a grey-white, not the sheet's cream.
    const [fr, fg, fb] = rgb(glassTones(LOOK, 'beer').head!)
    expect(fr - fb).toBeLessThan(24)
    expect(Math.min(fr, fg, fb)).toBeGreaterThan(190)
    for (const drink of PAIRING_DRINKS.filter(each => POURS[each].head)) {
      const tones = glassTones(LOOK, drink)
      expect(tones.head, drink).toBeDefined()
      expect(light(tones.head!), drink).toBeGreaterThan(light(tones.drink))
    }
  })

  it('darkens by the room\'s own shadow, so the evening pours its own', () => {
    const evening = lookWith(EVENING_LOOK)
    expect(glassTones(evening, 'rum').drink).not.toBe(glassTones(LOOK, 'rum').drink)
    // What is only mixed is the same in any room; what is deepened takes the room's shadow.
    expect(glassTones(evening, 'scotch').body).toBe(glassTones(LOOK, 'scotch').body)
    expect(glassTones(evening, 'scotch').drink).not.toBe(glassTones(LOOK, 'scotch').drink)
  })

  it('draws its ice, its heavy base and its rim bead in tones of the look\'s glass', () => {
    expect(iceTone(LOOK)).not.toBe(MATERIAL_TINT.glass.tint)
    expect(baseTone(LOOK)).toBe(deepen(MATERIAL_TINT.glass.rim, 0.2, LOOK))
    expect(ICE_ALPHA).toBeGreaterThan(0.3)
    expect(WATER_ALPHA).toBeGreaterThanOrEqual(0.4)
    expect(GLINT_ALPHA).toBeLessThan(0.6)
  })
})

// ── its shapes ────────────────────────────────────────────────────────

describe('the glass\'s shapes', () => {
  it('stands every glass on the desk, its rim the highest thing, its lip rounded over a wall that has a thickness', () => {
    for (const vessel of GLASS_VESSELS) {
      const shape = VESSELS[vessel]
      const outline = glassOutline(shape)
      expect(outline[0], vessel).toEqual({ h: 0, r: 0 })
      expect(outline[outline.length - 1], vessel).toEqual({ h: floorOf(shape), r: 0 })
      const top = shape.outside[shape.outside.length - 1]!, mouth = shape.inside[0]!
      expect(mouth.h, vessel).toBe(top.h)
      expect(top.r - mouth.r, vessel).toBeGreaterThan(0.1)
      const arrays = turned(outline, GLASS_SEGMENTS.high)
      let low = Infinity, high = -Infinity
      for (let i = 2; i < arrays.positions.length; i += 3) { low = Math.min(low, arrays.positions[i]!); high = Math.max(high, arrays.positions[i]!) }
      expect(low, vessel).toBeCloseTo(0, 5)
      expect(high, vessel).toBeGreaterThan(heightOf(shape))
      expect(high, vessel).toBeLessThan(heightOf(shape) + 0.3)
    }
  })

  it('keeps its inside within its outside at every height, and its floor above the desk', () => {
    for (const vessel of GLASS_VESSELS) {
      const shape = VESSELS[vessel]
      expect(floorOf(shape), vessel).toBeGreaterThan(0.5)
      const inside = outlinesOf(shape).inside
      for (let i = 1; i < inside.length; i++) expect(inside[i]!.h, vessel).toBeLessThanOrEqual(inside[i - 1]!.h + 1e-6)
      for (let h = floorOf(shape) + 0.05; h < heightOf(shape); h += 0.25) {
        expect(insideAt(shape, h), `${vessel} at ${h.toFixed(2)}`).toBeLessThan(outsideAt(shape, h) - 0.08)
      }
    }
  })

  it('gives every glass the same room across, wider than the widest of them, so a narrow glass stands narrower', () => {
    for (const vessel of GLASS_VESSELS) {
      const shape = VESSELS[vessel]
      expect(2 * widestOf(shape), vessel).toBeLessThan(GLASS_ROOM)
      expect(footOf(shape), vessel).toBeGreaterThan(2.4)
      const extent = glassExtent(shape)
      expect(extent.x).toBe(GLASS_ROOM)
      expect(extent.z).toBe(heightOf(shape))
      expect(extent.y).toBeGreaterThan(2 * widestOf(shape) * Math.cos(GLASS_REST.pitch) - 1e-9)
      // Waiting on the shelf it is measured by itself: as wide as it is, and as tall as it stands tipped that far,
      // never less (its rim and its foot each taken as wide as its widest).
      const across = 2 * widestOf(shape), tip = Math.abs(GLASS_WAITING_PITCH)
      const waiting = glassExtent(shape, GLASS_WAITING_PITCH, true)
      expect(waiting.x, vessel).toBeCloseTo(across, 9)
      expect(waiting.y, vessel).toBeCloseTo(across * Math.cos(tip) + heightOf(shape) * Math.sin(tip), 9)
      expect(waiting.z).toBe(heightOf(shape))
      // So in a square room (the shelf's) it is never drawn smaller than in the room every glass shares.
      const shared = glassExtent(shape, GLASS_WAITING_PITCH)
      expect(Math.max(waiting.x, waiting.y), vessel).toBeLessThanOrEqual(Math.max(shared.x, shared.y) + 1e-9)
    }
    // The empty glass that waits there is drawn at least an eighth larger than at the tip it waited at before (-0.8).
    const empty = VESSELS[EMPTY_VESSEL]
    const before = glassExtent(empty, -0.8)
    const now = glassExtent(empty, GLASS_WAITING_PITCH, true)
    expect(Math.max(before.x, before.y) / Math.max(now.x, now.y)).toBeGreaterThan(1.125)
  })

  it('holds what it holds inside its wall at every level as it is poured, the same number of points all the way', () => {
    for (const drink of PAIRING_DRINKS) {
      const pour = POURS[drink]
      const shape = VESSELS[pour.vessel]
      const full = levelOf(shape, pour.fill)
      expect(full, drink).toBeGreaterThan(floorOf(shape))
      expect(full, drink).toBeLessThan(heightOf(shape) - 0.5)
      const outline = liquidOutline(shape, full)
      for (const fraction of [0.1, 0.35, 0.7, 1]) {
        const level = floorOf(shape) + (full - floorOf(shape)) * fraction
        const at = liquidAt(shape, outline, level)
        expect(at.length, drink).toBe(outline.length)
        for (const point of at) {
          expect(point.h, drink).toBeLessThanOrEqual(level + 1e-9)
          expect(point.r, `${drink} at ${point.h.toFixed(2)}`).toBeLessThanOrEqual(insideAt(shape, point.h) - LIQUID_INSET + 1e-6)
        }
        // Closed at the floor, open at the level: its top is a disc of its own, laid there.
        expect(at[0], drink).toEqual({ h: outline[0]!.h, r: 0 })
        expect(at[at.length - 1], drink).toEqual({ h: level, r: liquidEdge(shape, level) })
        expect(liquidEdge(shape, level), drink).toBeCloseTo(insideAt(shape, level) - LIQUID_INSET, 9)
      }
    }
  })

  it('floats its ice on the top and within the glass, and lays a head on the top', () => {
    for (const drink of PAIRING_DRINKS) {
      const pour = POURS[drink]
      const shape = VESSELS[pour.vessel]
      const full = levelOf(shape, pour.fill)
      for (const place of icePlaces(shape, full, pour.ice, 2.3)) {
        expect(Math.hypot(place.x, place.y) + 2.3 * 0.71, drink).toBeLessThan(insideAt(shape, full))
        expect(place.z, drink).toBeLessThan(full)
        expect(place.z + 2.3 / 2, drink).toBeGreaterThan(full)
      }
      if (pour.head) {
        const head: readonly Ring[] = headOutline(shape, full, 0.4)
        for (const point of head) expect(point.r, drink).toBeLessThan(insideAt(shape, point.h))
        expect(Math.max(...head.map(point => point.h)), drink).toBeGreaterThan(full)
      }
    }
    expect(triangles(iceCube(2))).toBe(12)
  })

  it('stands a heavy base inside a flat-floored glass, and lays a bead along every lip, over the wall', () => {
    let based = 0
    for (const vessel of GLASS_VESSELS) {
      const shape = VESSELS[vessel]
      const slab = baseSlab(shape)
      if (slab) {
        based++
        for (const point of slab) {
          expect(point.h, vessel).toBeGreaterThan(0)
          expect(point.h, vessel).toBeLessThan(floorOf(shape))
          expect(point.r, vessel).toBeLessThan(outsideAt(shape, point.h))
        }
      }
      const bead = rimBead(shape)
      const top = heightOf(shape)
      expect(Math.max(...bead.map(point => point.h)), vessel).toBeGreaterThan(top)
      for (const point of bead) expect(point.r, vessel).toBeLessThan(widestOf(shape) + 0.3)
    }
    // The tumbler, the highball and the pint at least carry the weight of their glass in their floor.
    expect(baseSlab(VESSELS.tumbler)).not.toBeNull()
    expect(baseSlab(VESSELS.highball)).not.toBeNull()
    expect(based).toBeGreaterThanOrEqual(3)
  })

  it('keeps within the triangle budget at every tier, the fullest glass with everything in it', () => {
    for (const tier of ['high', 'mid', 'low'] as const) {
      for (const drink of PAIRING_DRINKS) {
        const pour = POURS[drink]
        const shape = VESSELS[pour.vessel]
        const full = levelOf(shape, pour.fill)
        const segments = GLASS_SEGMENTS[tier]
        const slab = baseSlab(shape)
        const drawn = 2 * triangles(turned(glassOutline(shape), segments)) // the glass, and its silhouette while it waits
          + triangles(turned(liquidOutline(shape, full), segments))
          + triangles(turned(SURFACE_DISC, segments)) + triangles(turned(MENISCUS, segments)) + 2 * triangles(turned(SURFACE_DISC, 16))
          + (pour.head ? triangles(turned(headOutline(shape, full, 1.1), segments)) : 0)
          + (slab ? triangles(turned(slab, segments)) : 0)
          + triangles(turned(rimBead(shape), segments))
          + pour.ice * 12
          // Its shadows: at most three layers of two triangles each, four of them.
          + 4 * 3 * 2
        expect(drawn, `${tier} ${drink}`).toBeLessThan(TRIANGLE_BUDGET)
      }
    }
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
/** Everything a lent library made, so a test can ask whether it was let go. */
let madeThings: { destroyed: number }[] = []
class Geometry3D {
  destroyed = 0
  readonly positions: Float32Array | undefined
  readonly dynamic: boolean
  readonly attributes: { readonly aPosition: { readonly buffer: { updates: number; update(): void } } }
  constructor(readonly options: Record<string, unknown> = {}) {
    madeThings.push(this)
    this.positions = options['positions'] instanceof Float32Array ? options['positions'] : undefined
    this.dynamic = options['dynamic'] === true
    this.attributes = { aPosition: { buffer: { updates: 0, update() { this.updates++ } } } }
  }
  destroy(): void { this.destroyed++ }
}
class PlaneGeometry extends Geometry3D {}
class Made {
  destroyed = 0
  label = ''
  alpha: number
  constructor(readonly options: Record<string, unknown> = {}) {
    this.alpha = typeof options['alpha'] === 'number' ? options['alpha'] : 1
    if (typeof options['label'] === 'string') this.label = options['label']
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

type Fields = Partial<Record<'anchor' | 'level' | 'tier' | 'calm' | 'look', unknown>>

/** The scene handle as far as the glass asks: where it stands, the tier,
 *  calm, the look, being told of a change, and the entry's draft. */
function standInScene(over: Fields = {}, held: Record<string, DecorValue[]> = {}) {
  const listeners = new Set<() => void>()
  const drafts = new Set<(word: string) => void>()
  const entry = new Map(Object.entries(held))
  const fields: Record<string, unknown> = { anchor: 'shelf', level: 0, tier: 'low', calm: false, look: LOOK, ...over }
  const keep = vi.fn()
  const scene = {
    version: 4,
    word: 'pairing',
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
    draft: {
      read: (word: string) => entry.get(word) ?? [],
      add: (word: string, value: DecorValue) => {
        const held = entry.get(word) ?? []
        if (held.includes(value)) return
        entry.set(word, [...held, value])
        for (const listener of [...drafts]) listener(word)
      },
      remove: (word: string, value: DecorValue) => {
        const held = entry.get(word) ?? []
        if (!held.includes(value)) return
        entry.set(word, held.filter(one => one !== value))
        for (const listener of [...drafts]) listener(word)
      },
      set: (word: string, values: readonly DecorValue[]) => { entry.set(word, [...values]); for (const listener of [...drafts]) listener(word) },
      watch: (listener: (word: string) => void) => { drafts.add(listener); return () => { drafts.delete(listener) } },
    },
    keep,
    resource: async () => null,
    watch: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
  } as unknown as DecorScene
  return {
    scene,
    keep,
    listeners,
    drafts,
    write(values: DecorValue[]) { scene.draft.set('pairing', values) },
    change(next: Fields) { Object.assign(fields, next); for (const listener of [...listeners]) listener() },
    /** Change what it reads and tell nobody, as a still's second cast is stood. */
    quietly(next: Fields) { Object.assign(fields, next) },
  }
}

const makeWith = (scene?: DecorScene, props?: Partial<GlassProps>, context: DecorContext = lent): GlassInstance =>
  makeGlass(scene ? { ...context, scene } : context, decorProps(GLASS_SCHEMA, props).props)

/** Every mesh under a node, depth first. */
const meshesOf = (node: unknown): Mesh3D[] => {
  const out: Mesh3D[] = []
  const walk = (at: Node3D): void => { if (at instanceof Mesh3D) out.push(at); for (const child of at.children) walk(child) }
  walk(node as Node3D)
  return out
}
const partsOf = (made: GlassInstance, part: string): Mesh3D[] => meshesOf(made.node).filter(mesh => mesh.label === `${GLASS_PART_LABEL}${part}`)
const partOf = (made: GlassInstance, part: string): Mesh3D | undefined => partsOf(made, part)[0]
/** What tips it the rest of the way while it waits. */
const tipOf = (made: GlassInstance): Node3D => (made.node as unknown as Node3D).children.find(child => child.label === 'journal:pairing:tip')!
/** Every triangle it draws, a shared shape counted once for each time it is drawn. */
const drawnTriangles = (made: GlassInstance): number => meshesOf(made.node).reduce((sum, mesh) => {
  const indices = mesh.geometry.options['indices'] as ArrayLike<number> | undefined
  return sum + (indices ? indices.length / 3 : 2)
}, 0)
/** What lifts and leans: the glass's own parent. */
const bodyOf = (made: GlassInstance): Node3D => partOf(made, 'glass')!.parent!
/** Where its shadows lie: the floor beside its body, holding one node per shadow made. */
const floorOf3D = (made: GlassInstance): Node3D | undefined => bodyOf(made).parent!.children.find(child => child.label === 'journal:pairing:floor')
/** The highest point of what it holds, as drawn now. */
const drawnLevel = (made: GlassInstance): number => {
  const positions = partOf(made, 'drink')!.geometry.positions!
  let high = -Infinity
  for (let i = 2; i < positions.length; i += 3) high = Math.max(high, positions[i]!)
  return high
}
/** The shadows: the quads laid on the desk, with their colours. */
const shadowColours = (made: GlassInstance): number[] =>
  meshesOf(made.node).filter(mesh => mesh.material instanceof FlatMaterial && !mesh.label.startsWith(GLASS_PART_LABEL) && (mesh.parent?.visible ?? true))
    .map(mesh => mesh.material.options['baseColor'] as number)

describe('the glass, made', () => {
  beforeEach(() => {
    madeThings = []
    // jsdom has canvases and no WebGL: the device is asked, and has nothing optional.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => null) as never)
  })
  afterEach(() => { vi.restoreAllMocks() })

  it('is made, stepped, set to every fixture and back, and let go twice, when lent the libraries', () => {
    expect(conformDecor(glassDecor, glassFixtures, { context: lent })).toEqual([])
    expect(conformDecor(glassDecor, glassFixtures, { context: { ...lent, scene: standInScene().scene } })).toEqual([])
    expect(conformDecor(glassDecor, glassFixtures, { context: { ...fullRoad, scene: standInScene({ tier: 'high' }, { pairing: ['wine'] }).scene } })).toEqual([])
  }, 120_000)

  it('as it comes is an empty glass of the look\'s glass, with a light shadow of its own and nothing else', () => {
    const glass = makeWith(standInScene().scene)
    expect(glass.shown).toEqual({ drink: 'none', vessel: 'tumbler' })
    expect(partOf(glass, 'drink')).toBeUndefined()
    const material = partOf(glass, 'glass')!.material
    expect(material.label).toBe('journal:glass:tint:plain')
    expect(material.options['alphaMode']).toBe('blend')
    expect(new Set(shadowColours(glass))).toEqual(new Set([toNumber(LOOK.shadow)]))
    expect(MATERIAL_PRESETS.glass.shade).toBeLessThan(0.2)
    expect(glass.portable).toBe(true)
    // The stand-in waits on the shelf, where it is measured by itself; set out, it has the room every glass has.
    expect(glass.extent).toEqual(glassExtent(VESSELS.tumbler, GLASS_WAITING_PITCH, true))
    glass.dispose()
    const out = makeWith(standInScene({ anchor: 'prop' }).scene)
    expect(out.extent.x).toBe(GLASS_ROOM)
    out.dispose()
  })

  it('poured, shows its drink in its colour under the glass\'s wall, and lays the drink\'s colour where the light through it lands', () => {
    const glass = makeWith(standInScene().scene, { drink: 'whiskey' })
    expect(glass.shown).toEqual({ drink: 'whiskey', vessel: 'tumbler' })
    const tones = glassTones(LOOK, 'whiskey')
    // Its side in the colour the light through it takes, lit from within a little against the wall's veil.
    const drink = partOf(glass, 'drink')!
    expect(drink.material.options['baseColor']).toBe(toNumber(tones.body))
    expect(drink.material.options['emissive']).toBeDefined()
    expect(drink.geometry.dynamic).toBe(true)
    // Its top deep, seen from above; the meniscus where it climbs the wall; the window's glint toward the key.
    expect(partOf(glass, 'top')!.material.options['baseColor']).toBe(toNumber(tones.drink))
    expect(partOf(glass, 'meniscus')!.material.options['baseColor']).toBe(toNumber(tones.edge))
    const glints = partsOf(glass, 'glint')
    expect(glints).toHaveLength(2)
    expect(glints[0]!.material).toBeInstanceOf(FlatMaterial)
    expect(glints[0]!.material.options['baseColor']).toBe(toNumber(LOOK.lightKey))
    expect(glints[0]!.material.alpha).toBe(GLINT_ALPHA)
    expect(glints[1]!.geometry).toBe(glints[0]!.geometry)
    // Ice of its own: pale, cool, seen through, tipped so a face catches the key.
    const ice = partsOf(glass, 'ice')
    expect(ice).toHaveLength(1)
    expect(ice[0]!.material).not.toBe(partOf(glass, 'glass')!.material)
    expect(ice[0]!.material.options['baseColor']).toBe(toNumber(iceTone(LOOK)))
    expect(ice[0]!.material.alpha).toBe(ICE_ALPHA)
    expect(ice[0]!.parent!.rotation.x !== 0 || ice[0]!.parent!.rotation.y !== 0).toBe(true)
    // A heavy base and a bead along its lip that the light catches.
    expect(partOf(glass, 'base')!.material.options['baseColor']).toBe(toNumber(baseTone(LOOK)))
    expect(partOf(glass, 'rim')!.material.options['baseColor']).toBe(toNumber(LOOK.lightKey))
    expect(shadowColours(glass)).toContain(toNumber(tones.body))
    // Made already poured: what it holds stands at its level at once.
    const shape = VESSELS.tumbler
    expect(glass.level).toBeCloseTo(levelOf(shape, POURS.whiskey.fill), 6)
    glass.dispose()

    const beer = makeWith(standInScene().scene, { drink: 'beer' })
    expect(partOf(beer, 'head')!.material.options['baseColor']).toBe(toNumber(glassTones(LOOK, 'beer').head!))
    // Under a head nothing of the top shows: no meniscus, no glint.
    expect(partOf(beer, 'meniscus')).toBeUndefined()
    expect(partOf(beer, 'glint')).toBeUndefined()
    beer.dispose()
    // Water is never taken for an empty glass: seen through at a weight, with its line at the wall and a cube of ice.
    const water = makeWith(standInScene().scene, { drink: 'water' })
    expect(partOf(water, 'drink')!.material.options['alphaMode']).toBe('blend')
    expect(partOf(water, 'drink')!.material.alpha).toBe(WATER_ALPHA)
    expect(partOf(water, 'meniscus')!.material.options['baseColor']).toBe(toNumber(glassTones(LOOK, 'water').edge))
    expect(partsOf(water, 'ice')).toHaveLength(1)
    expect(shadowColours(water)).not.toContain(toNumber(MATERIAL_TINT.glass.tint))
    water.dispose()
    // Under a stem nothing stands in for a base.
    const wine = makeWith(standInScene().scene, { drink: 'wine' })
    expect(partOf(wine, 'base')).toBeUndefined()
    wine.dispose()
  })

  it('a press asks to be used, and lifts it once and sets it down; less motion asked for, it only asks', () => {
    const glass = makeWith(standInScene().scene)
    glass.update(0, 5)
    expect(glass.tap!(partOf(glass, 'glass') as unknown as P.Container3D)).toBe('use')
    const span = (MOTION.settle + MOTION.state) / 1000
    glass.update(0, 5 + span / 2)
    expect(bodyOf(glass).position.z).toBeCloseTo(CLINK.lift, 6)
    expect(bodyOf(glass).rotation.y).toBeCloseTo(CLINK.lean, 6)
    glass.update(0, 5 + span + 0.01)
    expect(bodyOf(glass).position.z).toBe(0)
    glass.dispose()

    const calm = makeWith(standInScene({ calm: true }).scene)
    calm.update(0, 5)
    expect(calm.tap!(partOf(calm, 'glass') as unknown as P.Container3D)).toBe('use')
    calm.update(0, 5.1)
    expect(bodyOf(calm).position.z).toBe(0)
    // Its one act does what a press does, for whoever has no pointer.
    expect(calm.acts?.map(act => act.key)).toEqual([GLASS_KEYS.pour])
    expect(calm.acts?.[0]?.label).toBe('Say what you had with it')
    expect(calm.acts?.[0]?.run()).toBe('use')
    calm.dispose()
  })

  it('lifts a little under the pointer and higher in the hand, leaning, its shadow letting go; let go, it settles', () => {
    const glass = makeWith(standInScene().scene, { drink: 'wine' })
    glass.update(0, 2)
    // Made, it paints only the shadows it casts on the desk: the glass's own and the wine's light.
    const shadowsMade = (): number => (floorOf3D(glass)?.children.length ?? 0)
    expect(shadowsMade()).toBe(2)
    const restingBytes = glass.textureBytes
    glass.hovered!(true)
    expect(glass.hand).toBe('hover')
    glass.update(0, 2 + MOTION.state / 1000)
    expect(bodyOf(glass).position.z).toBeCloseTo(GLASS_POSES.hover.lift, 6)
    // The first lift paints the two it casts off the desk, once.
    expect(shadowsMade()).toBe(4)
    expect(glass.textureBytes).toBeGreaterThan(restingBytes)
    glass.carried!(true)
    expect(glass.hand).toBe('carried')
    // Under the pointer while carried changes nothing.
    glass.hovered!(false)
    expect(glass.hand).toBe('carried')
    glass.update(0, 3)
    expect(bodyOf(glass).position.z).toBeCloseTo(GLASS_POSES.carried.lift, 6)
    expect(bodyOf(glass).rotation.y).toBeCloseTo(GLASS_POSES.carried.lean, 6)
    // In the hand the lifted shadow shows and the resting one is gone.
    const quads = meshesOf(glass.node).filter(mesh => mesh.material instanceof FlatMaterial)
    expect(quads.filter(mesh => mesh.parent!.visible).length).toBeGreaterThan(0)
    glass.carried!(false)
    glass.update(0, 4)
    expect(glass.hand).toBe('rest')
    expect(bodyOf(glass).position.z).toBe(0)
    expect(shadowsMade()).toBe(4)
    glass.dispose()

    const calm = makeWith(standInScene({ calm: true }).scene)
    calm.update(0, 1)
    calm.carried!(true)
    expect(bodyOf(calm).position.z).toBeCloseTo(GLASS_POSES.carried.lift, 6)
    calm.dispose()
  })

  it('shows what the entry holds under its word, made already poured, and pours what it is told next, hugging the wall', () => {
    const { scene, write, drafts } = standInScene({}, { pairing: ['Wine'] })
    const glass = makeWith(scene, { drink: 'rum' })
    expect(glass.shown).toEqual({ drink: 'wine', vessel: 'stem' })
    expect(glass.level).toBeCloseTo(levelOf(VESSELS.stem, POURS.wine.fill), 6)

    glass.update(0, 10)
    write(['Wine', 'coffee'])
    expect(glass.shown).toEqual({ drink: 'coffee', vessel: 'cortado' })
    const shape = VESSELS.cortado
    const full = levelOf(shape, POURS.coffee.fill)
    expect(glass.level).toBeCloseTo(floorOf(shape), 6)
    expect(partOf(glass, 'drink')!.visible).toBe(false)
    glass.update(0, 10 + POUR_TIME / 2000)
    const middle = glass.level
    expect(middle).toBeGreaterThan(floorOf(shape))
    expect(middle).toBeLessThan(full)
    expect(drawnLevel(glass)).toBeCloseTo(middle, 3)
    // Its top rides the level, stretched to the wall there.
    const surface = partOf(glass, 'top')!.parent!
    expect(surface.position.z).toBeCloseTo(middle, 6)
    expect(surface.scale.x).toBeCloseTo(liquidEdge(shape, middle), 6)
    expect(partOf(glass, 'drink')!.geometry.attributes.aPosition.buffer.updates).toBeGreaterThan(0)
    glass.update(0, 10 + POUR_TIME / 1000 + 0.01)
    expect(glass.level).toBeCloseTo(full, 6)
    expect(drawnLevel(glass)).toBeCloseTo(full, 3)

    // It says what it shows, the entry's drink over its own, so a still makes it as it stands.
    expect(glass.showing).toEqual({ drink: 'coffee', vessel: 'poured' })
    // Words of the participant's own leave it as its tile sets it.
    write(['a single malt my uncle brought'])
    expect(glass.shown).toEqual({ drink: 'rum', vessel: 'tumbler' })
    expect(glass.showing).toEqual({ drink: 'rum', vessel: 'poured' })
    glass.dispose()
    expect(drafts.size).toBe(0)
  })

  it('waits on the shelf tipped further, its silhouette deeper; taken down it rights itself and lets the silhouette go', () => {
    const { scene, change } = standInScene({ anchor: 'shelf' })
    const glass = makeWith(scene)
    glass.update(0, 1)
    expect(glass.waiting).toBe(true)
    expect(tipOf(glass).rotation.x).toBeCloseTo(GLASS_WAITING_PITCH - GLASS_REST.pitch, 9)
    const silhouette = partOf(glass, 'silhouette')!
    expect(silhouette.geometry).toBe(partOf(glass, 'glass')!.geometry)
    expect(silhouette.material.options['alphaMode']).toBe('blend')
    expect(glass.extent).toEqual(glassExtent(VESSELS.tumbler, GLASS_WAITING_PITCH, true))
    // Its heavy base drawn denser, the weight that tells a glass from a ring.
    expect(partOf(glass, 'base')!.material.alpha).toBe(BASE_ALPHA.waiting)
    expect(BASE_ALPHA.waiting).toBeGreaterThan(BASE_ALPHA.out)
    // The stage reads its tip once; the glass tips itself the rest of the way.
    expect(glass.rest).toBe(GLASS_REST)

    change({ anchor: 'prop' })
    expect(glass.waiting).toBe(false)
    expect(partOf(glass, 'silhouette')).toBeUndefined()
    expect(partOf(glass, 'base')!.material.alpha).toBe(BASE_ALPHA.out)
    expect(glass.extent).toEqual(glassExtent(VESSELS.tumbler))
    const span = MOTION.settle / 1000
    glass.update(0, 1 + span / 2)
    const halfway = tipOf(glass).rotation.x
    expect(halfway).toBeLessThan(0)
    expect(halfway).toBeGreaterThan(GLASS_WAITING_PITCH - GLASS_REST.pitch)
    glass.update(0, 1 + span + 0.01)
    expect(tipOf(glass).rotation.x).toBe(0)
    glass.dispose()

    // Less motion asked for, it rights itself at once.
    const calm = standInScene({ anchor: 'shelf', calm: true })
    const still = makeWith(calm.scene)
    still.update(0, 1)
    calm.change({ anchor: 'prop' })
    expect(tipOf(still).rotation.x).toBe(0)
    still.dispose()
  })

  it('finds itself on the shelf when it is stood there after it was made: told before its first step, or never told', () => {
    // Told before its first step (the stage stands what it made): already there, not tipping over at load.
    const told = standInScene({ anchor: 'prop' })
    const early = makeWith(told.scene)
    told.change({ anchor: 'shelf' })
    early.update(0, 1)
    expect(early.waiting).toBe(true)
    expect(tipOf(early).rotation.x).toBeCloseTo(GLASS_WAITING_PITCH - GLASS_REST.pitch, 9)
    early.dispose()

    // Never told (a still's second cast is made, then stood): its first step reads where it stands, and it is already there.
    const silent = standInScene({ anchor: 'prop' })
    const glass = makeWith(silent.scene)
    expect(glass.waiting).toBe(false)
    silent.quietly({ anchor: 'shelf' })
    glass.update(1 / 60, 1 / 60)
    expect(glass.waiting).toBe(true)
    expect(partOf(glass, 'silhouette')).toBeDefined()
    expect(glass.extent).toEqual(glassExtent(VESSELS.tumbler, GLASS_WAITING_PITCH, true))
    expect(tipOf(glass).rotation.x).toBeCloseTo(GLASS_WAITING_PITCH - GLASS_REST.pitch, 9)
    // After its first step, a quiet change is still found, and it rights itself over the settle time.
    silent.quietly({ anchor: 'prop' })
    glass.update(1 / 60, 1)
    expect(glass.waiting).toBe(false)
    glass.update(1 / 60, 1 + MOTION.settle / 2000)
    expect(tipOf(glass).rotation.x).toBeLessThan(0)
    glass.update(1 / 60, 1 + MOTION.settle / 1000 + 0.01)
    expect(tipOf(glass).rotation.x).toBe(0)
    // Nothing changed, nothing is made again.
    const made = partOf(glass, 'glass')!.geometry
    glass.update(1 / 60, 2)
    expect(partOf(glass, 'glass')!.geometry).toBe(made)
    glass.dispose()
  })

  it('draws, waiting with everything in it, within the triangle budget at every tier', () => {
    for (const tier of ['high', 'mid', 'low'] as const) {
      for (const drink of PAIRING_DRINKS) {
        const glass = makeWith(standInScene({ tier, anchor: 'shelf' }).scene, { drink })
        expect(drawnTriangles(glass), `${tier} ${drink}`).toBeLessThan(TRIANGLE_BUDGET)
        glass.dispose()
      }
    }
  })

  it('pours an answer as the scene puts it under its word when it is chosen in the panel, and lets it go when it is unchosen', () => {
    // What the scene is asked to do on a choice (W2-07's integrator note): add the answer's id under the
    // aspect's word, and remove it when the answer is let go. The glass shows the last answer held.
    const { scene } = standInScene({ calm: true, anchor: 'prop' })
    const glass = makeWith(scene, { drink: 'none' })
    glass.update(0, 1)
    scene.draft.add('pairing', 'wine')
    expect(glass.shown).toEqual({ drink: 'wine', vessel: 'stem' })
    scene.draft.add('pairing', 'beer')
    expect(glass.shown).toEqual({ drink: 'beer', vessel: 'pint' })
    scene.draft.remove('pairing', 'beer')
    expect(glass.shown).toEqual({ drink: 'wine', vessel: 'stem' })
    scene.draft.remove('pairing', 'wine')
    expect(glass.shown).toEqual({ drink: 'none', vessel: 'tumbler' })
    // Typed words of the participant's own, kept as typed, leave it as its tile sets it.
    scene.draft.add('pairing', 'my uncle\'s rye')
    expect(glass.shown).toEqual({ drink: 'none', vessel: 'tumbler' })
    // Another word's answers are not the glass's.
    scene.draft.add('moment', 'coffee')
    expect(glass.shown).toEqual({ drink: 'none', vessel: 'tumbler' })
    glass.dispose()
  })

  it('with less motion asked for, what it is told is poured at once', () => {
    const { scene, write } = standInScene({ calm: true })
    const glass = makeWith(scene)
    glass.update(0, 3)
    write(['beer'])
    expect(glass.shown).toEqual({ drink: 'beer', vessel: 'pint' })
    expect(glass.level).toBeCloseTo(levelOf(VESSELS.pint, POURS.beer.fill), 6)
    glass.dispose()
  })

  it('ignores a value its field refuses, changes only the fields given, and is poured again when they change what is shown', () => {
    const glass = makeWith(standInScene().scene, { drink: 'scotch' })
    glass.set!({ drink: 'mezcal' } as unknown as Partial<GlassProps>)
    expect(glass.shown).toEqual({ drink: 'scotch', vessel: 'tulip' })
    glass.set!({ vessel: 'snifter' })
    expect(glass.shown).toEqual({ drink: 'scotch', vessel: 'snifter' })
    glass.set!({ drink: 'none' })
    expect(glass.shown).toEqual({ drink: 'none', vessel: 'snifter' })
    expect(partOf(glass, 'drink')).toBeUndefined()
    glass.dispose()
  })

  it('is made again when its look or its tier changes, finer at a finer tier', () => {
    const { scene, change } = standInScene({ tier: 'low' })
    const glass = makeWith(scene, { drink: 'whiskey' })
    const coarse = partOf(glass, 'glass')!.geometry
    expect(coarse.positions!.length / 3 % (GLASS_SEGMENTS.low + 1)).toBe(0)
    change({ tier: 'high' })
    const fine = partOf(glass, 'glass')!.geometry
    expect(fine).not.toBe(coarse)
    expect(coarse.destroyed).toBe(1)
    expect(fine.positions!.length / 3 % (GLASS_SEGMENTS.high + 1)).toBe(0)
    change({ look: lookWith(EVENING_LOOK) })
    expect(partOf(glass, 'glass')!.geometry).not.toBe(fine)
    // Nothing else changed: made again at once, not poured.
    expect(glass.level).toBeCloseTo(levelOf(VESSELS.tumbler, POURS.whiskey.fill), 6)
    glass.dispose()
  })

  it('lets go of everything it made, once, however often it is told to, and stops listening', () => {
    const { scene, listeners, drafts } = standInScene({}, { pairing: ['soda'] })
    const glass = makeWith(scene)
    glass.dispose()
    glass.dispose()
    expect(listeners.size).toBe(0)
    expect(drafts.size).toBe(0)
    const kept = madeThings.filter(thing => thing.destroyed !== 1)
    expect(kept).toEqual([])
    expect((glass.node as unknown as Node3D).destroyed).toBeGreaterThan(0)
  })
})

// ── its words ─────────────────────────────────────────────────────────

describe('the glass\'s words', () => {
  const locales = shippedLocales(paths.catalogs)

  it('are a sound fragment in the fourteen locales the shell ships, and no other fragment names one of its keys', () => {
    expect([...locales].sort()).toEqual(['ar', 'de', 'en', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'pt', 'ru', 'tr', 'zh'])
    expect(fragmentProblems(WORDS, locales)).toEqual([])
    expect(Object.keys(WORDS).sort()).toEqual([...locales].sort())
    const mine = Object.keys(WORDS['en']!)
    const { problems } = gather(findFragments(DOMAIN), locales)
    expect(problems.filter(problem => mine.some(key => problem.includes(key)) || problem.includes('artifacts/glass'))).toEqual([])
  })

  it('say every key the glass uses, every answer and every family of its list, and nothing more', () => {
    const groups = [...new Set(PAIRING_STARTER.values.map(value => value.group!))]
    const used = [
      ...Object.values(GLASS_KEYS),
      ...PAIRING_STARTER.values.map(value => choiceLabelKey('pairing', value.id)),
      ...groups.map(group => choiceGroupKey('pairing', group)),
    ].sort()
    expect(Object.keys(WORDS['en']!).sort()).toEqual(used)
    for (const key of used) expect(key.startsWith('journal.glass.') || key.startsWith('journal.choice.pairing.') || key.startsWith('journal.choice-group.pairing.')).toBe(true)
    // Each locale says them in its own words, not in English.
    for (const locale of locales.filter(locale => locale !== 'en')) {
      for (const key of [GLASS_KEYS.label, GLASS_KEYS.hint, GLASS_KEYS.pour, choiceGroupKey('pairing', groups[0]!)]) {
        expect(WORDS[locale]![key], `${locale} ${key}`).not.toBe(WORDS['en']![key])
      }
    }
  })

  it('open its line with the pairing seal\'s own word in every language, so a page reads the same whichever stands', () => {
    const seal = JSON.parse(readFileSync(join(ARTIFACTS, 'seal', 'words', 'words.json'), 'utf8')) as Words
    for (const locale of locales) expect(WORDS[locale]![GLASS_KEYS.part], locale).toBe(seal[locale]!['journal.seal.pairing.part'])
  })

  it('name a drink the moment list also names as the moment list does, in every language', () => {
    const moment = JSON.parse(readFileSync(join(DOMAIN, 'experience', 'words', 'words.json'), 'utf8')) as Words
    let shared = 0
    for (const value of PAIRING_STARTER.values) {
      const theirs = choiceLabelKey('moment', value.id)
      if (!(theirs in moment['en']!)) continue
      shared++
      for (const locale of locales) expect(WORDS[locale]![choiceLabelKey('pairing', value.id)], `${locale} ${value.id}`).toBe(moment[locale]![theirs])
    }
    expect(shared).toBeGreaterThanOrEqual(9)
  })

  it('ask what was drunk, a short question in every language, never instructions', () => {
    for (const locale of locales) {
      const hint = WORDS[locale]![GLASS_KEYS.hint]!
      expect(hint, locale).toMatch(/[?？؟]$/)
      expect(hint.length, locale).toBeLessThan(40)
    }
  })

  it('never answer a bare key', () => {
    expect(glassWord(GLASS_KEYS.label, key => key)).toBe('a glass')
    expect(glassWord(GLASS_KEYS.label, key => (key === GLASS_KEYS.label ? 'un verre' : key))).toBe('un verre')
  })
})

// ── its bee ───────────────────────────────────────────────────────────

describe('the glass\'s bee', () => {
  let ioc: ReturnType<typeof standInIoc>

  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })

  afterEach(() => {
    Reflect.deleteProperty(window, 'ioc')
  })

  it('offers the word `pairing` as a prop, and brings the glass only when the registry is asked to', async () => {
    await import('./glass.drone.js')
    // The registry's own bee may load after this one.
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)

    expect(registry.names()).toEqual(['pairing'])
    expect(registry.roleOf('pairing')).toBe('prop')
    expect(registry.named('pairing')).toBeUndefined()

    const [brought] = await registry.load(['pairing'])
    expect(brought?.name).toBe('pairing')
    expect(brought?.label).toBe(glassDecor.label)
    expect(decorRole(brought!)).toBe('prop')
    expect(registry.named('pairing')).toBe(brought)
  }, 30_000)

  it('takes the word from the pairing seal once brought, without the seal being touched; the seal stands where the glass cannot be brought', async () => {
    const seal: DecorArtifact = {
      name: 'pairing', label: 'Pairing', role: 'seal', schema: {}, still: { at: 0 },
      make: () => { throw new Error('a stand-in seal is never made here') },
    }
    const registry = new DecorRegistry()
    registry.add(seal)
    ioc.register(DECOR_REGISTRY_KEY, registry)
    await import('./glass.drone.js')
    // Until the glass is brought, the seal stands.
    expect(registry.named('pairing')).toBe(seal)
    const [brought] = await registry.load(['pairing'])
    expect(brought?.role).toBe('prop')
    expect(registry.named('pairing')).toBe(brought)
    expect(registry.superseded()).toEqual(['pairing'])

    // A glass that cannot be brought leaves the seal standing.
    const failing = new DecorRegistry()
    failing.add(seal)
    failing.offer({ name: 'pairing', role: 'prop', load: async () => { throw new Error('not here') } })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const [standing] = await failing.load(['pairing'])
    warn.mockRestore()
    expect(standing).toBe(seal)
  }, 30_000)

  it('registers itself, and does nothing when pulsed', async () => {
    const bee = await import('./glass.drone.js')
    const drone = ioc.get(BEE_KEY) as { pulse(grammar: string): Promise<void>; iocKey: string }
    expect(drone).toBeInstanceOf(bee.GlassDecorDrone)
    expect(drone.iocKey).toBe(BEE_KEY)
    const before = [...ioc.services.keys()]
    await drone.pulse('')
    expect([...ioc.services.keys()]).toEqual(before)
  }, 30_000)
})

// ── its directory ─────────────────────────────────────────────────────

describe('the glass\'s directory', () => {
  it('has the parts every artifact has, its answers and its words', () => {
    const names = readdirSync(here)
    for (const part of ['glass.drone.ts', 'glass-decor.ts', 'glass.fixtures.ts', 'glass.spec.ts', 'pairing-starter.json', 'words']) expect(names).toContain(part)
    expect(readdirSync(join(here, 'words'))).toEqual(['words.json'])
  })

  it('registers from its bee only, and the bee brings the glass\'s code only when it is wanted', () => {
    const bee = readFileSync(join(here, 'glass.drone.ts'), 'utf8')
    const atLoad = loadedAtLoad(bee)
    expect(atLoad.filter(spec => spec.startsWith('.') && resolve(here, spec).startsWith(here + sep))).toEqual([])
    expect(atLoad.sort()).toEqual(['../../kit/decor.js', '@hypercomb/core'])
    expect(bee).toContain('import(\'./glass-decor.js\')')
    expect(bee).toContain('name: \'pairing\'')
    expect(bee).toContain('role: \'prop\'')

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
    // The look spec's own test for a colour literal (look/journal-look.spec.ts).
    const LITERAL = /(?<![\w.])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b(?!\s*[=(:?!])|\b0x[0-9a-f]{6}\b|\b(?:rgba?|hsla?|oklch|oklab|color-mix)\(/i
    const holders = sourcesHere()
      .filter(path => !path.endsWith('.spec.ts'))
      .filter(path => LITERAL.test(readFileSync(path, 'utf8')))
    expect(holders).toEqual([])
    for (const file of ['pairing-starter.json', join('words', 'words.json')]) expect(LITERAL.test(readFileSync(join(here, file), 'utf8')), file).toBe(false)
  })
})
