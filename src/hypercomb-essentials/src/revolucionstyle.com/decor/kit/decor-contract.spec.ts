// revolucionstyle.com/decor/kit/decor-contract.spec.ts
//
// The artifact contract, version 6 (decor.ts, scene.ts), held to:
//
//   - version 1 is still inside it, under its old names, but for the one
//     name version 3 retired (`JOURNAL_TRAITS`), and whatever conformed to
//     version 2, 3, 4 or 5 conforms to version 6 as it is;
//   - what version 6 added (the one look): an aspect may picture its answers
//     (`DecorAspect.pictures`, `AnswerPictures`), asked with an
//     `AnswerPictureAsk`: whether an answer has a picture, the shipped
//     picture's signature, what the entry's own is painted from and the
//     painting as work spread over frames. Optional: an aspect without
//     pictures is an aspect still. Conformance holds pictures that are
//     offered to being a way to ask (`isAnswerPictures`) and paints nothing;
//   - what version 5 added (W3-R01, seats): an artifact may lend places on
//     itself (`DecorInstance.seats`, `DecorSeat`), say what each takes
//     (`seatTakes`), ask for a seat's guest itself (`asks`), and be told a
//     seat was filled or a guest of its asking pressed (`seated`,
//     `tapSeat`); a guest reads its seat off its handle (`DecorScene.seat`).
//     Every member is optional. Conformance looks every seat over, after
//     every set, tells the notice, makes no guest and presses nothing;
//   - what version 3 added (gate G1): the notices a frame gives what it
//     handles, an artifact's named acts, what a room sets out, and the
//     module a tile's settings document names (D-38), a signature only;
//   - what version 4 added (W2-00, D-38): the registry brings an artifact
//     module by its signature (`DecorRegistry.module`), runs it once a page,
//     one at a time, and holds what is offered for its word while it is
//     heard as that module's own: it never stands for the word, never
//     displaces the package's artifact, and is checked as any offer is,
//     against the role of the word's own artifact. It is heard until its
//     evaluation settles (within a cap), so a module given up on at the
//     limit that offers late never reaches the word; an offer for another
//     word meanwhile (a shipped bee's) keeps its word, and never displaces;
//   - conformance answers faults and never throws, whatever a set leaves;
//   - props are typed fields and nothing else gets through;
//   - a dedicated artifact stands in place of the generic seal for its word,
//     and the seals are not edited; what stands is what has its code here,
//     so a word never goes missing while a better artifact is only on offer;
//   - an artifact and a setting are run through their fixtures
//     (`conformDecor`, `conformSetting`), here against a small fake of each;
//   - an artifact whose `set` cannot show what it was not made with fails;
//   - a setting lacking an anchor for any role, or for the shelf, fails, and
//     so does a shelf that holds one;
//   - a setting's colours are the look's: its lamps name a colour of the
//     look, and its overrides are exactly the ones `lookWith` keeps.
//
// An artifact's own spec runs the same check on the real thing:
//
//   expect(conformDecor(penDecor, PEN_FIXTURES)).toEqual([])

import { describe, expect, expectTypeOf, it, vi } from 'vitest'
import type * as P from '@pixi/3d'
import { LOOK, lookWith, type Hex, type Look, type LookToken, type Tier } from '../look/journal-look.js'
import type { PaintCanvas } from './canvas-texture.js'
import * as kit from './decor.js'
import {
  DECOR_ANCHORS, DECOR_CONTRACT_VERSION, DECOR_DEPTH_LIMIT, DECOR_ROLES, DECOR_SETTINGS_SLOT,
  DECOR_SETTINGS_SLOT_DECLARATION, DECOR_SHELF, DecorRegistry,
  conformDecor, conformSetting, decorDefaults, decorProps, decorRole, decorWords, isAnswerPictures, isDecorModule,
  type AnswerPictureAsk, type AnswerPictures,
  type DecorAct, type DecorAnchors, type DecorArtifact, type DecorArtifactV2, type DecorAsk, type DecorAspect, type DecorContext, type DecorFixture,
  type DecorInstance, type DecorPoint, type DecorPropsOf, type DecorPropsSchema, type DecorRole, type DecorSeat,
  type DecorSetting, type DecorSettingFixture, type DecorSettingsDocument, type DecorSettingsRead, type DecorValue,
} from './decor.js'
import type { DecorScene } from './scene.js'
import { spend, whole, type Spread } from './spread.js'
import { sourceSignature, type DecorSource } from './texture-cache.js'

// Nothing here is drawn, so the lent libraries are never touched.
const lent = { pixi: {}, p3d: {} } as unknown as DecorContext
const node = (): P.Container3D => ({}) as unknown as P.Container3D
const unmade = (): never => { throw new Error('not made in a spec') }

// Made here, so no scan of the source takes them for a real signature, a
// colour of the look, or a word the journal says. The tint is a colour the
// look does not have, so an override with it always changes something.
const SIG = 'a'.repeat(64)
const TINT: Hex = `#${'8b'.repeat(3)}`
const key = (...parts: string[]): string => ['journal', ...parts].join('.')

// ── a small fake artifact ─────────────────────────────────────────────

const PEN_PROPS = {
  ink: { kind: 'choice', options: ['black', 'sepia', 'oxblood'], default: 'sepia' },
  nib: { kind: 'number', default: 0.5, min: 0.2, max: 1.2 },
  engraving: { kind: 'text', default: '', max: 24 },
  capped: { kind: 'flag', default: false },
  tint: { kind: 'colour', default: TINT },
  picture: { kind: 'signature', default: '' },
} as const satisfies DecorPropsSchema
type PenProps = DecorPropsOf<typeof PEN_PROPS>

/** What a pen made in this spec was shown with, in order. */
interface PenLog { shown: PenProps[]; made: number; gone: number }

const penMaker = (log: PenLog) => (_context: DecorContext, props: PenProps = decorDefaults(PEN_PROPS)): DecorInstance<PenProps> => {
  let now = props
  log.made++
  log.shown.push(now)
  let gone = false
  return {
    node: node(),
    extent: { x: 14, y: 1.2, z: 1.2 },
    rest: { yaw: 0.3, pitch: 0.1, sway: 0.1 },
    portable: true,
    update: () => undefined,
    tap: () => 'write',
    set(next) { now = { ...now, ...next }; log.shown.push(now) },
    dispose() { if (!gone) log.gone++; gone = true },
  }
}

const penWith = (log: PenLog = { shown: [], made: 0, gone: 0 }): DecorArtifactV2<typeof PEN_PROPS> => ({
  name: 'pen',
  label: 'a fountain pen',
  labelKey: key('pen', 'label'),
  hint: 'Press the pen to write.',
  hintKey: key('pen', 'hint'),
  role: 'tool',
  schema: PEN_PROPS,
  still: { at: 0, yaw: 0.4, pitch: 0.2 },
  make: penMaker(log),
})
const pen = penWith()

const PEN_FIXTURES: readonly DecorFixture<typeof PEN_PROPS>[] = [
  { name: 'as it comes' },
  { name: 'oxblood, broad nib', props: { ink: 'oxblood', nib: 1.1 } },
  { name: 'engraved', props: { engraving: 'J. W.', capped: true }, at: 2 },
]

/** The pen, said wrong in one way. */
const wrong = (change: Record<string, unknown>): DecorArtifact =>
  ({ ...pen, ...change }) as unknown as DecorArtifact
const wrongFixtures = (...fixtures: unknown[]): readonly DecorFixture[] => fixtures as readonly DecorFixture[]
/** The pen with nothing to vary, said wrong in one way: for what has nothing
 *  to do with props, so one fixture is enough to show it. */
const unvaried = (change: Record<string, unknown>): DecorArtifact => wrong({ schema: {}, ...change })
const AS_IT_COMES: readonly DecorFixture[] = [{ name: 'as it comes' }]
/** What an artifact with fields is told when its fixtures show it one way. */
const ONE_WAY = 'pen: its schema has fields and every fixture shows it as it comes; one must show it otherwise, or nothing proves it can be set'

// ── a small fake setting ──────────────────────────────────────────────

const at = (x: number, y: number, z = 0): DecorPoint => ({ x, y, z })

const ROOM_ANCHORS: DecorAnchors = {
  'header': { at: at(0, 0.3), room: { x: 0.6, y: 0.1 } },
  'beside-header': { at: at(-0.4, 0.3), room: { x: 0.14, y: 0.1 } },
  'surface': { at: at(0, -0.05), room: { x: 0.42, y: 0.5 } },
  'tool': { at: at(0.3, -0.2), room: { x: 0.16, y: 0.04 }, step: at(0, -0.05) },
  'seal': { at: at(0.42, 0.2), room: { x: 0.04, y: 0.04 }, step: at(0, -0.05) },
  'prop': { at: at(-0.4, -0.2), room: { x: 0.12, y: 0.12 }, step: at(0, -0.14) },
  'stack': { at: at(-0.42, 0.05), room: { x: 0.14, y: 0.2 } },
  'press': { at: at(0.4, -0.3), room: { x: 0.08, y: 0.08 } },
  'frame': { at: at(-0.4, 0.15), room: { x: 0.12, y: 0.16 } },
  'shelf': { at: at(0.48, 0.25), room: { x: 0.05, y: 0.05 }, step: at(0, -0.06) },
}

// It writes no colour but its two overrides. Its lamps and its ground name
// colours of the look.
const room: DecorSetting = {
  name: 'spec-room',
  label: 'a room for a spec',
  labelKey: key('setting', 'spec-room'),
  light: {
    key: { color: 'lightKey', intensity: 3, from: at(-1, 2, 2) },
    fill: { color: 'lightFill', intensity: 0.6, from: at(2, 1, 2) },
    rim: { color: 'lightRim', intensity: 0.4, from: at(1, 1, -2) },
    air: { sky: 'lightSky', ground: 'lightBounce', intensity: 0.4 },
  },
  ground: { color: 'ground' },
  exposure: 1,
  anchors: ROOM_ANCHORS,
  look: { inkLoud: TINT, smoke: TINT },
  traits: ['view'],
}

const ROOM_FIXTURES: readonly DecorSettingFixture[] = [
  { name: 'nearly empty', standing: { 'header': 1, 'beside-header': 1, 'surface': 1, 'shelf': 12 } },
  // A second sheet has no room on the surface, so it is counted on the shelf.
  { name: 'the full desk', standing: { 'header': 1, 'beside-header': 1, 'surface': 1, 'tool': 4, 'seal': 8, 'prop': 3, 'stack': 1, 'press': 1, 'frame': 1, 'shelf': 1 } },
]

/** The room, said wrong in one way. */
const wrongRoom = (change: Record<string, unknown>): DecorSetting =>
  ({ ...room, ...change }) as unknown as DecorSetting
const without = (name: string): DecorSetting => {
  const anchors: Record<string, unknown> = { ...ROOM_ANCHORS }
  delete anchors[name]
  return wrongRoom({ anchors })
}

// ── version 1 is still inside version 2 ───────────────────────────────

describe('the contract keeps version 1', () => {
  it('says which version it is', () => {
    expect(DECOR_CONTRACT_VERSION).toBe(6)
    expect(DECOR_DEPTH_LIMIT).toBe(2)
  })

  it('still has every name version 1 exported, but the one version 3 retired', () => {
    for (const name of [
      'DECOR_REGISTRY_KEY', 'DecorRegistry', 'JOURNAL_VIEW', 'JOURNAL_KIND', 'JOURNAL_COHORT',
      'decorWords', 'writeAspect',
    ]) expect(kit, name).toHaveProperty(name)
    // The view's traits are derived from the registry (scene/seams/traits.ts),
    // so no written list of them is kept here any more.
    expect(kit).not.toHaveProperty('JOURNAL_TRAITS')
    // The types, by the names version 1 gave them.
    expectTypeOf<kit.DecorAsk>().toEqualTypeOf<'write' | 'use'>()
    expectTypeOf<kit.DecorChoice['label']>().toBeString()
    expectTypeOf<kit.DecorAspect['part']>().toBeString()
    expectTypeOf<kit.DecorInstance['dispose']>().toBeFunction()
  })

  it('takes an artifact, a context and an instance written against version 1 as they are', () => {
    // What a bare stage hands an artifact today: the two libraries and nothing else.
    const bare: DecorContext = { pixi: lent.pixi, p3d: lent.p3d }
    const v1: kit.DecorArtifact = {
      name: 'ashtray',
      label: 'an ashtray',
      hint: 'Press it.',
      make: (): kit.DecorInstance => ({ node: node(), extent: { x: 1, y: 1, z: 1 }, update: () => undefined, dispose: () => undefined }),
    }
    const made = v1.make(bare)
    expect(made.extent).toEqual({ x: 1, y: 1, z: 1 })
    expectTypeOf<DecorContext['scene']>().toEqualTypeOf<DecorScene | undefined>()
    expectTypeOf<DecorContext['extras']>().toEqualTypeOf<typeof import('@pixi/3d/extras') | undefined>()
  })

  it('names the nine roles, and the shelf as an anchor that is not a role', () => {
    expect([...DECOR_ROLES]).toEqual(['header', 'beside-header', 'surface', 'tool', 'seal', 'prop', 'stack', 'press', 'frame'])
    expect(DECOR_SHELF).toBe('shelf')
    expect([...DECOR_ANCHORS]).toEqual([...DECOR_ROLES, 'shelf'])
    expect((DECOR_ROLES as readonly string[]).includes(DECOR_SHELF)).toBe(false)
  })

  it('has the look\'s tiers and no list of its own', () => {
    expectTypeOf<kit.DecorTier>().toEqualTypeOf<Tier>()
    expectTypeOf<DecorScene['tier']>().toEqualTypeOf<'low' | 'mid' | 'high'>()
  })

  it('reads an artifact that states no role as version 1 wrote it', () => {
    expect(decorRole({})).toBe('prop')
    expect(decorRole({ aspect: { part: 'Burn', choices: () => [] } })).toBe('seal')
    expect(decorRole({ role: 'frame', aspect: { part: 'Burn', choices: () => [] } })).toBe('frame')
  })
})

// ── props: typed fields only ──────────────────────────────────────────

describe('props', () => {
  it('describes the props a schema takes, field by field', () => {
    expectTypeOf<PenProps>().toEqualTypeOf<{
      readonly ink: 'black' | 'sepia' | 'oxblood'
      readonly nib: number
      readonly engraving: string
      readonly capped: boolean
      readonly tint: Hex
      readonly picture: string
    }>()
  })

  it('stands every field at its default when nothing is given', () => {
    expect(decorDefaults(PEN_PROPS)).toEqual({ ink: 'sepia', nib: 0.5, engraving: '', capped: false, tint: TINT, picture: '' })
    expect(decorProps(PEN_PROPS)).toEqual({ props: decorDefaults(PEN_PROPS), refused: [] })
    expect(decorProps(PEN_PROPS, null).refused).toEqual([])
  })

  it('takes what each field takes and leaves the rest at their defaults', () => {
    const read = decorProps(PEN_PROPS, { ink: 'oxblood', nib: 1.2, engraving: 'J. W.', capped: true, tint: TINT.toUpperCase(), picture: SIG })
    expect(read.refused).toEqual([])
    expect(read.props).toEqual({ ink: 'oxblood', nib: 1.2, engraving: 'J. W.', capped: true, tint: TINT.toUpperCase(), picture: SIG })
    expect(decorProps(PEN_PROPS, { nib: 0.2 }).props).toEqual({ ...decorDefaults(PEN_PROPS), nib: 0.2 })
  })

  it('refuses a field the schema does not have', () => {
    const read = decorProps(PEN_PROPS, { ink: 'black', onPress: 'alert(1)' })
    expect(read.refused).toEqual([{ field: 'onPress', why: 'unknown' }])
    expect(read.props).toEqual({ ...decorDefaults(PEN_PROPS), ink: 'black' })
    expect(read.props).not.toHaveProperty('onPress')
  })

  it('refuses anything that is not a typed value: code, an object, a list', () => {
    const read = decorProps(PEN_PROPS, {
      engraving: () => 'run me',
      ink: { toString: () => 'black' },
      nib: ['0.5'],
      capped: 'yes',
      tint: 0,
    })
    expect(read.refused).toEqual([
      { field: 'engraving', why: 'kind' },
      { field: 'ink', why: 'kind' },
      { field: 'nib', why: 'kind' },
      { field: 'capped', why: 'kind' },
      { field: 'tint', why: 'kind' },
    ])
    expect(read.props).toEqual(decorDefaults(PEN_PROPS))
  })

  it('refuses a value outside what its field holds', () => {
    const why = (given: Record<string, unknown>): unknown => decorProps(PEN_PROPS, given).refused
    expect(why({ ink: 'green' })).toEqual([{ field: 'ink', why: 'option' }])
    expect(why({ nib: 3 })).toEqual([{ field: 'nib', why: 'range' }])
    expect(why({ nib: 0.1 })).toEqual([{ field: 'nib', why: 'range' }])
    expect(why({ nib: Number.NaN })).toEqual([{ field: 'nib', why: 'kind' }])
    expect(why({ nib: Number.POSITIVE_INFINITY })).toEqual([{ field: 'nib', why: 'kind' }])
    expect(why({ engraving: 'x'.repeat(25) })).toEqual([{ field: 'engraving', why: 'range' }])
    expect(why({ engraving: 'two\nlines' })).toEqual([{ field: 'engraving', why: 'shape' }])
    expect(why({ tint: 'red' })).toEqual([{ field: 'tint', why: 'shape' }])
    expect(why({ picture: 'not-a-signature' })).toEqual([{ field: 'picture', why: 'shape' }])
    expect(why({ picture: SIG.toUpperCase() })).toEqual([{ field: 'picture', why: 'shape' }])
  })

  it('holds words to 240 letters where the field names no length', () => {
    const schema = { note: { kind: 'text', default: '' } } as const satisfies DecorPropsSchema
    expect(decorProps(schema, { note: 'x'.repeat(240) }).refused).toEqual([])
    expect(decorProps(schema, { note: 'x'.repeat(241) }).refused).toEqual([{ field: 'note', why: 'range' }])
  })

  it('refuses a document that is not a record of fields', () => {
    for (const given of ['ink=black', 7, true, ['ink', 'black'], new Map([['ink', 'black']]), () => ({ ink: 'black' })]) {
      const read = decorProps(PEN_PROPS, given)
      expect(read.refused).toEqual([{ field: '', why: 'document' }])
      expect(read.props).toEqual(decorDefaults(PEN_PROPS))
    }
  })

  it('lets no field name reach anything inherited', () => {
    const given = JSON.parse('{"__proto__":{"ink":"black"},"constructor":"x","toString":"y"}') as unknown
    const read = decorProps(PEN_PROPS, given)
    expect(read.refused.map(refusal => refusal.field).sort()).toEqual(['__proto__', 'constructor', 'toString'])
    expect(read.props).toEqual(decorDefaults(PEN_PROPS))
    expect(Object.getPrototypeOf(read.props)).toBe(Object.prototype)
    expect(({} as Record<string, unknown>)['ink']).toBeUndefined()
  })

  it('gives an artifact with no schema no props at all', () => {
    expect(decorProps(undefined, { ink: 'black' })).toEqual({ props: {}, refused: [{ field: 'ink', why: 'unknown' }] })
    expect(decorDefaults(undefined)).toEqual({})
  })

  it('answers a fresh record each time', () => {
    const one = decorDefaults(PEN_PROPS), two = decorDefaults(PEN_PROPS)
    expect(one).not.toBe(two)
    expect(one).toEqual(two)
  })
})

// ── the settings document ─────────────────────────────────────────────

describe('the settings document', () => {
  it('is kept in the decor slot, declared without triggers', () => {
    expect(DECOR_SETTINGS_SLOT).toBe('decor')
    expect(DECOR_SETTINGS_SLOT_DECLARATION).toEqual({ slot: 'decor', triggers: [] })
    expect(Object.isFrozen(DECOR_SETTINGS_SLOT_DECLARATION)).toBe(true)
  })

  it('gives the same artifact two versions on two tiles', () => {
    const mine: DecorSettingsDocument = { version: DECOR_CONTRACT_VERSION, artifact: 'pen', props: { ink: 'oxblood' } }
    const yours: DecorSettingsDocument = { version: DECOR_CONTRACT_VERSION, artifact: 'pen', props: { ink: 'black', nib: 1 } }
    expect(decorProps(pen.schema, mine.props).props.ink).toBe('oxblood')
    expect(decorProps(pen.schema, yours.props).props).toMatchObject({ ink: 'black', nib: 1 })
  })

  it('survives being kept: what is written is what is read', () => {
    const kept: DecorSettingsDocument = { version: DECOR_CONTRACT_VERSION, artifact: 'pen', props: { ink: 'black', capped: true } }
    const read = JSON.parse(JSON.stringify(kept)) as DecorSettingsDocument
    expect(decorProps(pen.schema, read.props)).toEqual({ props: { ...decorDefaults(PEN_PROPS), ink: 'black', capped: true }, refused: [] })
  })

  // ── version 3: the module the tile runs (D-38) ──

  it('may name the module the tile runs, by signature, and the reader may answer it; both optional', () => {
    expectTypeOf<DecorSettingsDocument['module']>().toEqualTypeOf<string | undefined>()
    expectTypeOf<DecorSettingsRead['module']>().toEqualTypeOf<string | undefined>()
    // A document from before it existed is still a document.
    const before: DecorSettingsDocument = { version: 2, artifact: 'pen', props: { ink: 'black' } }
    expect(before).not.toHaveProperty('module')
    // One that names its module keeps naming it, and its props stand beside it.
    const swapped: DecorSettingsDocument = { version: DECOR_CONTRACT_VERSION, artifact: 'pen', module: SIG, props: { ink: 'oxblood' } }
    const read = JSON.parse(JSON.stringify(swapped)) as DecorSettingsDocument
    expect(read.module).toBe(SIG)
    expect(decorProps(pen.schema, read.props).props.ink).toBe('oxblood')
  })

  it('takes a module only as a signature: a reference, never code, never a name', () => {
    expect(isDecorModule(SIG)).toBe(true)
    expect(isDecorModule('0'.repeat(32) + 'f'.repeat(32))).toBe(true)
    for (const value of [
      SIG.toUpperCase(), SIG.slice(1), `${SIG}0`, ` ${SIG}`, '', 'pen', 'javascript:alert(1)', './pen.js',
      undefined, null, 7, true, [SIG], { toString: () => SIG }, () => SIG,
    ]) expect(isDecorModule(value), String(value)).toBe(false)
  })
})

// ── the registry, and the rule of the word ────────────────────────────

/** A seal as version 1 wrote it and as the seals stand today: a word, an
 *  aspect, and no stated role. Frozen, so nothing can edit it. */
const sealOf = (name: string): DecorArtifact => Object.freeze({
  name,
  label: name,
  hint: `What its ${name} was.`,
  aspect: Object.freeze({ part: name, choices: () => [] }),
  make: unmade,
})
/** A seal that states its role. */
const statedSeal = (name: string): DecorArtifact => Object.freeze({ ...sealOf(name), role: 'seal' as const })
/** A dedicated artifact for a word: any role but the seal's. */
const dedicated = (name: string, role: DecorRole = 'prop'): DecorArtifact => Object.freeze({
  name,
  label: `the ${name} itself`,
  role,
  aspect: Object.freeze({ part: name, choices: () => [] }),
  make: unmade,
})

const SEAL_WORDS = ['humidor', 'flavour', 'strength', 'wrapper', 'vitola', 'burn', 'draw', 'pairing']

describe('DecorRegistry', () => {
  it('a dedicated artifact stands in place of the seal for its word', () => {
    const registry = new DecorRegistry()
    const seal = sealOf('flavour'), wheel = dedicated('flavour')
    registry.add(seal)
    expect(registry.named('flavour')).toBe(seal)
    expect(registry.roleOf('flavour')).toBe('seal')
    expect(registry.superseded()).toEqual([])

    registry.add(wheel)
    expect(registry.named('flavour')).toBe(wheel)
    expect(registry.roleOf('flavour')).toBe('prop')
    expect(registry.gather(['flavour'])).toEqual([wheel])
    expect(registry.gather()).toEqual([wheel])
    expect(registry.names()).toEqual(['flavour'])
    expect(registry.superseded()).toEqual(['flavour'])
  })

  it('whichever registered first', () => {
    const registry = new DecorRegistry()
    const seal = statedSeal('pairing'), glass = dedicated('pairing')
    registry.add(glass)
    registry.add(seal)
    expect(registry.named('pairing')).toBe(glass)
    expect(registry.gather()).toEqual([glass])
    expect(registry.names()).toEqual(['pairing'])
    expect(registry.superseded()).toEqual(['pairing'])
  })

  it('the seals are not edited: three words are taken and the other five seals still stand, in their order', () => {
    const registry = new DecorRegistry()
    const seals = SEAL_WORDS.map(sealOf)
    const before = seals.map(seal => JSON.stringify(seal))
    for (const seal of seals) registry.add(seal)
    // A picker, a wheel and a glass arrive from elsewhere, each only registering.
    const taken = [dedicated('humidor', 'frame'), dedicated('flavour'), dedicated('pairing')]
    for (const artifact of taken) registry.add(artifact)

    expect(registry.names()).toEqual(SEAL_WORDS)
    const standing = registry.gather(SEAL_WORDS)
    expect(standing.map(artifact => artifact.name)).toEqual(SEAL_WORDS)
    expect(standing.map(artifact => seals.includes(artifact))).toEqual([false, false, true, true, true, true, true, false])
    expect(standing.filter(artifact => taken.includes(artifact))).toEqual(taken)
    expect(registry.superseded()).toEqual(['humidor', 'flavour', 'pairing'])
    // Every seal is the object it was, untouched.
    expect(seals.every(Object.isFrozen)).toBe(true)
    expect(seals.map(seal => JSON.stringify(seal))).toEqual(before)
  })

  it('among two of the same rank the later one stands', () => {
    const registry = new DecorRegistry()
    const first = sealOf('burn'), second = statedSeal('burn')
    registry.add(first)
    registry.add(second)
    expect(registry.named('burn')).toBe(second)
    const one = dedicated('burn'), two = dedicated('burn', 'tool')
    registry.add(one)
    registry.add(two)
    expect(registry.named('burn')).toBe(two)
    expect(registry.roleOf('burn')).toBe('tool')
    // A seal arriving later still waits behind.
    registry.add(first)
    expect(registry.named('burn')).toBe(two)
  })

  it('says when it changes: once for each thing added or offered, and once when one that was brought lands', async () => {
    const registry = new DecorRegistry()
    let changes = 0
    registry.addEventListener('change', () => changes++)
    registry.add(sealOf('draw'))
    registry.add(dedicated('draw'))
    registry.offer({ name: 'cut', role: 'tool', load: async () => dedicated('cut', 'tool') })
    registry.addSetting(room)
    expect(changes).toBe(4)
    // Bringing it changes what stands for the word: said once, however many asked.
    await Promise.all([registry.load(['cut']), registry.load()])
    expect(changes).toBe(5)
    await registry.load()
    expect(changes).toBe(5)
  })

  it('a listener told of a landing finds the artifact standing', async () => {
    const registry = new DecorRegistry()
    const cutter = dedicated('cut', 'tool')
    registry.offer({ name: 'cut', role: 'tool', load: async () => cutter })
    const found: unknown[] = []
    registry.addEventListener('change', () => found.push(registry.named('cut')))
    await registry.load(['cut'])
    expect(found).toEqual([cutter])
  })

  it('a word does not go missing while its dedicated artifact is only on offer', async () => {
    const registry = new DecorRegistry()
    const seal = sealOf('humidor'), picker = dedicated('humidor', 'frame')
    // Whichever came first: the offer is heard before the seal here.
    registry.offer({ name: 'humidor', role: 'frame', load: async () => picker })
    registry.add(seal)
    // As today's scene asks (journal-scene.drone.ts): by `named` and by `gather`.
    expect(decorWords(['humidor'], 'journal', word => !!registry.named(word))).toEqual(['humidor'])
    expect(registry.named('humidor')).toBe(seal)
    expect(registry.gather(['humidor'])).toEqual([seal])
    expect(registry.gather()).toEqual([seal])
    expect(registry.roleOf('humidor')).toBe('seal')
    expect(registry.has('humidor')).toBe(true)
    // The seal is not waiting behind anything yet: it stands.
    expect(registry.superseded()).toEqual([])

    expect(await registry.load(['humidor'])).toEqual([picker])
    expect(registry.named('humidor')).toBe(picker)
    expect(registry.gather(['humidor'])).toEqual([picker])
    expect(registry.roleOf('humidor')).toBe('frame')
    expect(registry.superseded()).toEqual(['humidor'])
  })

  it('knows a word on offer before its code is brought', async () => {
    const registry = new DecorRegistry()
    const cutter = dedicated('cut', 'tool')
    const load = vi.fn(async () => cutter)
    registry.offer({ name: 'cut', role: 'tool', load })

    expect(registry.has('cut')).toBe(true)
    expect(registry.has('light')).toBe(false)
    expect(registry.roleOf('cut')).toBe('tool')
    expect(registry.names()).toEqual(['cut'])
    expect(registry.named('cut')).toBeUndefined()
    expect(registry.gather()).toEqual([])
    expect(load).not.toHaveBeenCalled()

    // However many ask at once, the code is brought once.
    const [one, two] = await Promise.all([registry.load(['cut']), registry.load()])
    expect(one).toEqual([cutter])
    expect(two).toEqual([cutter])
    expect(load).toHaveBeenCalledTimes(1)
    expect(registry.named('cut')).toBe(cutter)
    expect(registry.gather(['cut'])).toEqual([cutter])
    await registry.load(['cut'])
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('brings in the order asked, drops what it does not have, and never brings a seal that waits', async () => {
    const registry = new DecorRegistry()
    const sealLoad = vi.fn(async () => statedSeal('flavour'))
    const wheel = dedicated('flavour'), cigar = dedicated('cigar', 'beside-header')
    registry.offer({ name: 'flavour', role: 'seal', load: sealLoad })
    registry.offer({ name: 'flavour', role: 'prop', load: async () => wheel })
    registry.add(cigar)
    expect(await registry.load(['flavour', 'lighter', 'cigar'])).toEqual([wheel, cigar])
    expect(await registry.load()).toEqual([wheel, cigar])
    expect(sealLoad).not.toHaveBeenCalled()
  })

  it('never traps: what cannot be brought is left out, its seal goes on standing, and the next asking tries again', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    try {
      const registry = new DecorRegistry()
      const seal = sealOf('humidor'), picker = dedicated('humidor', 'frame')
      let broken = true
      const load = vi.fn(async () => { if (broken) throw new Error('the code did not arrive'); return picker })
      registry.add(seal)
      registry.offer({ name: 'humidor', role: 'frame', load })
      registry.offer({ name: 'moment', role: 'prop', load: async () => { throw new Error('nor this') } })
      // One that answers to another word is not what was offered.
      registry.offer({ name: 'light', role: 'tool', load: async () => dedicated('cut', 'tool') })
      let changes = 0
      registry.addEventListener('change', () => changes++)

      // On offer and not yet brought: every lookup answers the seal.
      expect(registry.named('humidor')).toBe(seal)
      expect(registry.gather(['humidor'])).toEqual([seal])
      expect(registry.roleOf('humidor')).toBe('seal')

      expect(await registry.load(['humidor', 'moment', 'light'])).toEqual([seal])
      expect(warn).toHaveBeenCalledTimes(3)
      // It could not be brought: every lookup still answers the seal, as
      // `load` did, and nothing is said to have changed.
      expect(registry.named('humidor')).toBe(seal)
      expect(registry.gather(['humidor'])).toEqual([seal])
      expect(registry.roleOf('humidor')).toBe('seal')
      expect(registry.superseded()).toEqual([])
      expect(registry.named('moment')).toBeUndefined()
      expect(registry.named('light')).toBeUndefined()
      expect(changes).toBe(0)

      broken = false
      expect(await registry.load(['humidor'])).toEqual([picker])
      expect(load).toHaveBeenCalledTimes(2)
      // Brought: every lookup answers the picker, in the picker's role.
      expect(registry.named('humidor')).toBe(picker)
      expect(registry.gather(['humidor'])).toEqual([picker])
      expect(registry.roleOf('humidor')).toBe('frame')
      expect(registry.superseded()).toEqual(['humidor'])
      expect(changes).toBe(1)
    } finally { warn.mockRestore() }
  })

  it('refuses what is brought in another role than it was offered in', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    try {
      const registry = new DecorRegistry()
      const seal = sealOf('vitola')
      registry.add(seal)
      // Offered as a frame, and what comes is a seal as version 1 wrote one:
      // it would have taken the word from the seal by its offer alone.
      registry.offer({ name: 'vitola', role: 'frame', load: async () => sealOf('vitola') })
      // Offered as a seal, and what comes says it is a tool.
      registry.offer({ name: 'burn', role: 'seal', load: async () => dedicated('burn', 'tool') })
      // Offered as what it is: a seal that states no role is a seal.
      const draw = sealOf('draw')
      registry.offer({ name: 'draw', role: 'seal', load: async () => draw })

      expect(await registry.load(['vitola', 'burn', 'draw'])).toEqual([seal, draw])
      const said = warn.mock.calls.map(call => `${String(call[0])} ${(call[1] as Error).message}`).sort()
      expect(said).toEqual([
        '[decor] burn could not be brought: it was offered as "seal" and stands as "tool"',
        '[decor] vitola could not be brought: it was offered as "frame" and stands as "seal"',
      ])
      // The seal that was there still stands, as a seal, behind nothing.
      expect(registry.named('vitola')).toBe(seal)
      expect(registry.roleOf('vitola')).toBe('seal')
      expect(registry.superseded()).toEqual([])
      expect(registry.named('burn')).toBeUndefined()
      // Whatever stands, the registry's role for it is the artifact's own.
      for (const name of registry.names()) {
        const standing = registry.named(name)
        if (standing) expect(registry.roleOf(name), name).toBe(decorRole(standing))
      }
    } finally { warn.mockRestore() }
  })

  it('holds the settings by the word each is chosen by', () => {
    const registry = new DecorRegistry()
    const evening = { ...room, name: 'evening' }
    registry.addSetting(room)
    registry.addSetting(evening)
    expect(registry.settings()).toEqual(['spec-room', 'evening'])
    expect(registry.setting('evening')).toBe(evening)
    expect(registry.setting('terrace')).toBeUndefined()
    // A setting is not an artifact: no word of the scene answers to it.
    expect(registry.names()).toEqual([])
  })
})

// ── version 4: a module brought by its signature (D-38) ───────────────

describe('DecorRegistry.module', () => {
  const OTHER = 'b'.repeat(64)
  const shipped = (): DecorArtifact => dedicated('cigar', 'beside-header')
  /** A module that offers as a shipped bee does: while it is run. */
  const offering = (registry: DecorRegistry, ...offers: { name: string; role: DecorRole; artifact: DecorArtifact }[]) =>
    vi.fn(async () => {
      for (const offer of offers) registry.offer({ name: offer.name, role: offer.role, load: async () => offer.artifact })
    })

  it('brings what the module offers for the word, and holds it as the module\'s own: the word is untouched', async () => {
    const registry = new DecorRegistry()
    const own = shipped(), swapped = dedicated('cigar', 'beside-header')
    registry.offer({ name: 'cigar', role: 'beside-header', load: async () => own })
    let changes = 0
    registry.addEventListener('change', () => changes++)

    const run = offering(registry, { name: 'cigar', role: 'beside-header', artifact: swapped })
    expect(await registry.module(SIG, 'cigar', 'beside-header', run)).toEqual({ artifact: swapped })
    expect(run).toHaveBeenCalledTimes(1)
    // What it offered stands for no word: the package's artifact is the word's.
    expect(await registry.load(['cigar'])).toEqual([own])
    expect(registry.named('cigar')).toBe(own)
    expect(registry.names()).toEqual(['cigar'])
    expect(registry.superseded()).toEqual([])
    // Only the package's artifact landing was said; the module's offer was not.
    expect(changes).toBe(1)
  })

  it('runs a signature once a page, however many ask, and one module at a time', async () => {
    const registry = new DecorRegistry()
    const first = dedicated('cigar', 'beside-header'), second = dedicated('cigar', 'beside-header')
    let open: () => void = () => undefined
    const gate = new Promise<void>(resolve => { open = resolve })
    const runFirst = vi.fn(async () => {
      registry.offer({ name: 'cigar', role: 'beside-header', load: async () => first })
      await gate
    })
    const runSecond = offering(registry, { name: 'cigar', role: 'beside-header', artifact: second })

    const one = registry.module(SIG, 'cigar', 'beside-header', runFirst)
    const two = registry.module(SIG, 'cigar', 'beside-header', runFirst)
    const other = registry.module(OTHER, 'cigar', 'beside-header', runSecond)
    await new Promise(resolve => setTimeout(resolve, 0))
    // The second module waits its turn while the first is still running.
    expect(runFirst).toHaveBeenCalledTimes(1)
    expect(runSecond).not.toHaveBeenCalled()
    open()
    expect(await one).toEqual({ artifact: first })
    expect(await two).toEqual({ artifact: first })
    // Each holds what it offered, told apart.
    expect(await other).toEqual({ artifact: second })
    expect(runSecond).toHaveBeenCalledTimes(1)
    // Asked again later, neither is run again.
    expect(await registry.module(SIG, 'cigar', 'beside-header', runFirst)).toEqual({ artifact: first })
    expect(runFirst).toHaveBeenCalledTimes(1)
    expect(registry.names()).toEqual([])
  })

  it('fails closed: nothing offered, a throw, another role, another word; the package\'s artifact goes on standing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    try {
      const registry = new DecorRegistry()
      const own = shipped()
      registry.add(own)
      const sig = (n: number): string => n.toString(16).padStart(64, '0')

      expect(await registry.module(sig(1), 'cigar', 'beside-header', vi.fn(async () => undefined))).toEqual({ why: 'nothing' })
      expect(await registry.module(sig(2), 'cigar', 'beside-header', vi.fn(async () => { throw new Error('it broke') }))).toEqual({ why: 'failed' })
      // Offered for the word, in a place the room does not keep for it.
      expect(await registry.module(sig(3), 'cigar', 'beside-header', offering(registry, { name: 'cigar', role: 'prop', artifact: dedicated('cigar', 'prop') })))
        .toEqual({ why: 'mismatch' })
      // Offered as the word, and what comes answers to another.
      expect(await registry.module(sig(4), 'cigar', 'beside-header', offering(registry, { name: 'cigar', role: 'beside-header', artifact: dedicated('pen', 'beside-header') })))
        .toEqual({ why: 'mismatch' })
      // Offered in the right role, and what comes stands in another.
      expect(await registry.module(sig(5), 'cigar', 'beside-header', offering(registry, { name: 'cigar', role: 'beside-header', artifact: dedicated('cigar', 'tool') })))
        .toEqual({ why: 'mismatch' })
      // Offered only for another word: nothing for this one (what it offered
      // for the other went to the words, into a place nothing held).
      expect(await registry.module(sig(6), 'cigar', 'beside-header', offering(registry, { name: 'pen', role: 'tool', artifact: dedicated('pen', 'tool') })))
        .toEqual({ why: 'nothing' })
      // Offered for the word, and then it threw: failed, whatever it offered.
      expect(await registry.module(sig(7), 'cigar', 'beside-header', vi.fn(async () => {
        registry.offer({ name: 'cigar', role: 'beside-header', load: async () => dedicated('cigar', 'beside-header') })
        throw new Error('it broke after offering')
      }))).toEqual({ why: 'failed' })
      // Run for one word, asked about another: one module is heard for one word.
      expect(await registry.module(sig(1), 'pen', 'tool', vi.fn(async () => undefined))).toEqual({ why: 'nothing' })

      expect(registry.named('cigar')).toBe(own)
      expect(registry.names()).toEqual(['cigar', 'pen'])
    } finally { warn.mockRestore() }
  })

  it('a module given up on at the limit is failed, and what it offers for the word after that is dropped', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    try {
      const registry = new DecorRegistry()
      const own = shipped()
      registry.add(own)
      let changes = 0
      registry.addEventListener('change', () => changes++)
      const late = dedicated('cigar', 'beside-header')
      const run = vi.fn(async () => {
        await new Promise(resolve => setTimeout(resolve, 60))
        registry.offer({ name: 'cigar', role: 'beside-header', load: async () => late })
      })
      expect(await registry.module(SIG, 'cigar', 'beside-header', run, { limit: 10 })).toEqual({ why: 'failed' })
      // It settles after it was given up on, and offers the word then.
      await new Promise(resolve => setTimeout(resolve, 120))
      expect(registry.named('cigar')).toBe(own)
      expect(await registry.load(['cigar'])).toEqual([own])
      expect(changes).toBe(0)
      // Asked again: still failed, never run twice.
      expect(await registry.module(SIG, 'cigar', 'beside-header', run, { limit: 10 })).toEqual({ why: 'failed' })
      expect(run).toHaveBeenCalledTimes(1)
    } finally { warn.mockRestore() }
  })

  it('a module still running at the hearing\'s cap stops being heard, and the next is run', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    try {
      const registry = new DecorRegistry()
      const hangs = vi.fn(() => new Promise<void>(() => undefined))
      const next = dedicated('cigar', 'beside-header')
      const runNext = offering(registry, { name: 'cigar', role: 'beside-header', artifact: next })
      const one = registry.module(SIG, 'cigar', 'beside-header', hangs, { limit: 10, hearing: 40 })
      const other = registry.module('b'.repeat(64), 'cigar', 'beside-header', runNext, { limit: 1000 })
      expect(await one).toEqual({ why: 'failed' })
      // Heard until the cap: the next waits its turn, then is run and stands.
      expect(runNext).not.toHaveBeenCalled()
      expect(await other).toEqual({ artifact: next })
      expect(runNext).toHaveBeenCalledTimes(1)
    } finally { warn.mockRestore() }
  })

  it('while a module is heard, a shipped bee\'s offer for another word keeps its word, never displacing what is held', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    try {
      const registry = new DecorRegistry()
      const own = shipped(), seal = dedicated('cigar', 'seal'), swapped = dedicated('cigar', 'beside-header')
      const pen = dedicated('pen', 'tool'), scroll = dedicated('scroll', 'surface'), scrollSeal = dedicated('scroll', 'seal')
      const rival = dedicated('scroll', 'surface')
      registry.add(own)
      registry.add(scrollSeal)
      registry.add(scroll)
      let changes = 0
      registry.addEventListener('change', () => changes++)
      const run = vi.fn(async () => {
        registry.offer({ name: 'cigar', role: 'beside-header', load: async () => swapped })
        // The shipped side, arriving at the same moment: a word nothing holds
        // yet, a place that is held, and the word being heard.
        registry.offer({ name: 'pen', role: 'tool', load: async () => pen })
        registry.offer({ name: 'scroll', role: 'surface', load: async () => rival })
        registry.add(seal)
      })
      expect(await registry.module(SIG, 'cigar', 'beside-header', run)).toEqual({ artifact: swapped })
      // The new word is the words' own, and said.
      expect(registry.has('pen')).toBe(true)
      expect(await registry.load(['pen'])).toEqual([pen])
      // What was held for another word was not displaced.
      expect(registry.named('scroll')).toBe(scroll)
      expect(registry.superseded()).toEqual(['scroll'])
      // The word being heard still answers with the package's own.
      expect(registry.has('cigar')).toBe(true)
      expect(registry.named('cigar')).toBe(own)
      expect(registry.names()).toEqual(['cigar', 'scroll', 'pen'])
      // Only the pen was said (taking its place, and landing).
      expect(changes).toBe(2)
      // Once it is no longer heard, offers go to the words as always.
      registry.offer({ name: 'scroll', role: 'surface', load: async () => rival })
      expect(await registry.load(['scroll'])).toEqual([rival])
    } finally { warn.mockRestore() }
  })

  it('never runs what is not named by a signature', async () => {
    const registry = new DecorRegistry()
    for (const name of ['cigar', SIG.toUpperCase(), SIG.slice(1), `${SIG} `, './cigar.js']) {
      const run = vi.fn(async () => undefined)
      expect(await registry.module(name, 'cigar', 'beside-header', run), name).toEqual({ why: 'nothing' })
      expect(run).not.toHaveBeenCalled()
    }
  })

  it('where a module offers the word more than once in its role the later stands; another word goes only where nothing holds it', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    try {
      const registry = new DecorRegistry()
      const held = dedicated('pen', 'tool')
      registry.add(held)
      const early = dedicated('cigar', 'beside-header'), late = dedicated('cigar', 'beside-header')
      const run = offering(registry,
        { name: 'cigar', role: 'beside-header', artifact: early },
        { name: 'pen', role: 'tool', artifact: dedicated('pen', 'tool') },
        { name: 'ashtray', role: 'prop', artifact: dedicated('ashtray', 'prop') },
        { name: 'cigar', role: 'beside-header', artifact: late },
        { name: 'cigar', role: 'seal', artifact: dedicated('cigar', 'seal') })
      expect(await registry.module(SIG, 'cigar', 'beside-header', run)).toEqual({ artifact: late })
      // It could not displace the pen; the ashtray took a place nothing held.
      expect(registry.named('pen')).toBe(held)
      expect(registry.names()).toEqual(['pen', 'ashtray'])
      // Nothing it offered for its own word reached the word.
      expect(registry.has('cigar')).toBe(false)
    } finally { warn.mockRestore() }
  })

  it('tells apart only what is offered while it runs: an offer after it has settled reaches the words like any bee\'s', async () => {
    const registry = new DecorRegistry()
    let later: () => void = () => undefined
    const run = vi.fn(async () => { later = () => registry.offer({ name: 'ashtray', role: 'prop', load: async () => dedicated('ashtray') }) })
    expect(await registry.module(SIG, 'cigar', 'beside-header', run)).toEqual({ why: 'nothing' })
    later()
    expect(registry.has('ashtray')).toBe(true)
  })
})

// ── an artifact, run through its fixtures ─────────────────────────────

describe('conformDecor', () => {
  it('passes an artifact that states everything version 2 asks', () => {
    expect(conformDecor(pen, PEN_FIXTURES)).toEqual([])
  })

  it('makes, steps, sets and lets go every fixture when it is lent the libraries', () => {
    const log: PenLog = { shown: [], made: 0, gone: 0 }
    expect(conformDecor(penWith(log), PEN_FIXTURES, { context: lent })).toEqual([])
    // Once for each fixture, then twice with no props at all.
    expect(log.made).toBe(PEN_FIXTURES.length + 2)
    expect(log.gone).toBe(log.made)
    // Each fixture was made with whole props (what it gave, over the
    // defaults), then set every other way in turn and back to its own.
    const plain = decorDefaults(PEN_PROPS)
    const broad = { ...plain, ink: 'oxblood', nib: 1.1 }
    const engraved = { ...plain, engraving: 'J. W.', capped: true }
    expect(log.shown).toEqual([
      plain, broad, engraved, plain,
      broad, plain, engraved, broad,
      engraved, plain, broad, engraved,
      plain, plain,
    ])
  })

  it('fails an artifact with fields to vary whose fixtures show it only as it comes', () => {
    expect(conformDecor(pen, [{ name: 'as it comes' }])).toEqual([ONE_WAY])
    expect(conformDecor(pen, [{ name: 'as it comes' }, { name: 'sepia, said aloud', props: { ink: 'sepia' } }])).toEqual([ONE_WAY])
    expect(conformDecor(pen, [{ name: 'capped', props: { capped: true } }])).toEqual([])
  })

  it('fails an artifact written against version 1, for what version 1 never stated', () => {
    const v1: DecorArtifact = { name: 'ashtray', label: 'an ashtray', make: unmade }
    expect(conformDecor(v1, [])).toEqual([
      'ashtray: it states no role',
      'ashtray: it states no props schema (one with nothing to vary states an empty one)',
      'ashtray: it states no still for the wall',
      'ashtray: it has no fixtures',
    ])
  })

  it('passes an artifact with nothing to vary, once it says so', () => {
    const plain: DecorArtifactV2<Record<never, never>> = {
      name: 'ashtray', label: 'an ashtray', role: 'prop', schema: {}, still: { at: 0 },
      make: () => ({ node: node(), extent: { x: 1, y: 1, z: 1 }, update: () => undefined, dispose: () => undefined }),
    }
    expect(conformDecor(plain, [{ name: 'as it comes' }], { context: lent })).toEqual([])
    expect(conformDecor(plain, [{ name: 'tinted', props: { tint: TINT } as never }])).toEqual([
      'ashtray: fixture "tinted" gives tint what its schema refuses (unknown)',
    ])
  })

  it.each([
    ['a name no tile could have', { name: 'Fountain Pen' }, 'Fountain Pen: its name is not a word a tile could be named'],
    ['no label', { label: ' ' }, 'pen: it has no label'],
    ['a role that is not a role', { role: 'shelf' }, 'pen: its role "shelf" is not one of the roles'],
    ['no role', { role: undefined }, 'pen: it states no role'],
    ['a key that is not the journal\'s', { labelKey: 'pen-label' }, 'pen: its labelKey is not a key under journal.'],
    ['a hint key that is not the journal\'s', { hintKey: 'journal.' }, 'pen: its hintKey is not a key under journal.'],
    ['a depth that is not a word', { depth: 'The Picker' }, 'pen: its depth is not the word of an artifact'],
    ['no still', { still: undefined }, 'pen: it states no still for the wall'],
    ['a still at no moment', { still: { at: -1 } }, 'pen: its still has no moment to be taken at'],
    ['a still looked at from nowhere', { still: { at: 0, yaw: Number.NaN } }, 'pen: its still is not a way to be looked at'],
    ['no make', { make: undefined }, 'pen: it has no make'],
    ['an aspect with no word', { aspect: { part: '', choices: () => [] } }, 'pen: its aspect has no word for its line to open with'],
    ['an aspect with nothing to ask', { aspect: { part: 'Ink' } }, 'pen: its aspect has no choices to ask for'],
    ['an aspect keyed elsewhere', { aspect: { part: 'Ink', partKey: 'ink', choices: () => [] } }, 'pen: its aspect.partKey is not a key under journal.'],
  ])('fails %s', (_what, change, sentence) => {
    expect(conformDecor(wrong(change), PEN_FIXTURES as readonly DecorFixture[])).toEqual([sentence])
  })

  it('takes a depth that is a word, its own or another\'s', () => {
    expect(conformDecor(wrong({ depth: 'pen' }), PEN_FIXTURES as readonly DecorFixture[])).toEqual([])
    expect(conformDecor(wrong({ depth: 'ink-well' }), PEN_FIXTURES as readonly DecorFixture[])).toEqual([])
  })

  it.each([
    ['a field named by no plain word', { 'nib-width': { kind: 'number', default: 1 } }, 'pen: the field "nib-width" is not named by a plain word'],
    ['a field of no kind', { nib: { kind: 'script', default: 'x' } }, 'pen: the field "nib" is not one of the kinds of field'],
    ['a field that is not a field', { nib: 'broad' }, 'pen: the field "nib" is not one of the kinds of field'],
    ['a default its own field refuses', { ink: { kind: 'choice', options: ['black'], default: 'sepia' } }, 'pen: the field "ink" refuses its own default (option)'],
    ['a default out of bounds', { nib: { kind: 'number', default: 2, min: 0, max: 1 } }, 'pen: the field "nib" refuses its own default (range)'],
    ['bounds nothing fits between', { nib: { kind: 'number', default: 1, min: 2, max: 1 } }, 'pen: the field "nib" has bounds nothing fits between'],
    ['words with no length', { engraving: { kind: 'text', default: '', max: 0 } }, 'pen: the field "engraving" has no length it could hold'],
    ['options said twice', { ink: { kind: 'choice', options: ['black', 'black'], default: 'black' } }, 'pen: the field "ink" has no clean list of options'],
    ['no options', { ink: { kind: 'choice', options: [], default: '' } }, 'pen: the field "ink" has no clean list of options'],
    ['a colour that is not one', { tint: { kind: 'colour', default: 'sepia' } }, 'pen: the field "tint" refuses its own default (shape)'],
    ['code for a default', { engraving: { kind: 'text', default: () => 'x' } }, 'pen: the field "engraving" refuses its own default (kind)'],
    ['a field that is nothing', { nib: null }, 'pen: the field "nib" is not one of the kinds of field'],
  ])('fails a schema with %s', (_what, props, sentence) => {
    const fails = conformDecor(wrong({ schema: props }), AS_IT_COMES)
    expect(fails).toContain(sentence)
    // One fixture shows a schema with fields one way; everything else said is about a field.
    expect(fails.filter(fail => fail !== ONE_WAY).every(fail => fail.includes('the field'))).toBe(true)
  })

  it('fails fixtures that are missing, unnamed, said twice or given what the schema refuses', () => {
    expect(conformDecor(pen, [])).toEqual(['pen: it has no fixtures'])
    expect(conformDecor(pen as DecorArtifact, wrongFixtures({ name: '' }))).toEqual(['pen: a fixture has no name'])
    expect(conformDecor(pen, [{ name: 'twin' }, { name: 'twin', props: { capped: true } }])).toEqual(['pen: two fixtures are called "twin"'])
    expect(conformDecor(pen as DecorArtifact, wrongFixtures(
      { name: 'green ink', props: { ink: 'green' } },
      { name: 'a script', props: { engraving: () => 'run me', onPress: 'x' } },
      { name: 'not props', props: 'ink=black' },
      { name: 'no moment', at: Number.NaN },
      { name: 'no words', words: 7 },
      { name: 'capped', props: { capped: true } },
    ))).toEqual([
      'pen: fixture "green ink" gives ink what its schema refuses (option)',
      'pen: fixture "a script" gives engraving what its schema refuses (kind)',
      'pen: fixture "a script" gives onPress what its schema refuses (unknown)',
      'pen: fixture "not props" gives props what its schema refuses (document)',
      'pen: fixture "no moment" has no moment to be taken at',
      'pen: fixture "no words" carries words that are not words',
    ])
  })

  it('fails what cannot be made, and says why', () => {
    const fails = conformDecor(unvaried({ make: () => { throw new Error('no canvas here') } }), AS_IT_COMES, { context: lent })
    expect(fails).toEqual([
      'pen: fixture "as it comes" could not be made: no canvas here',
      'pen: it could not be made with no props: no canvas here',
    ])
  })

  it('does not make anything without being lent the libraries', () => {
    const make = vi.fn(unmade)
    expect(conformDecor(wrong({ make }), PEN_FIXTURES as readonly DecorFixture[])).toEqual([])
    expect(make).not.toHaveBeenCalled()
  })

  const good = (): DecorInstance => ({
    node: node(), extent: { x: 2, y: 1, z: 1 }, update: () => undefined, set: () => undefined, dispose: () => undefined,
  })
  /** Something made wrong in one way, by an artifact with nothing to vary. */
  const madeWrong = (change: (made: Record<string, unknown>) => void, fixtures: readonly DecorFixture[] = AS_IT_COMES): string[] =>
    conformDecor(unvaried({ make: () => { const made = good() as unknown as Record<string, unknown>; change(made); return made } }), fixtures, { context: lent })

  it.each([
    ['nothing made', (): unknown => null, 'it made nothing'],
    ['no node', (made: Record<string, unknown>) => { delete made['node'] }, 'it has no node'],
    ['no room taken', (made: Record<string, unknown>) => { made['extent'] = { x: 2, y: 0, z: 1 } }, 'its extent is not a room it could take'],
    ['a rest that is not one', (made: Record<string, unknown>) => { made['rest'] = { yaw: 0, pitch: Number.NaN, sway: 0 } }, 'its rest is not a way to be looked at'],
    ['no update', (made: Record<string, unknown>) => { delete made['update'] }, 'it has no update'],
    ['no dispose', (made: Record<string, unknown>) => { delete made['dispose'] }, 'it has no dispose'],
    ['a page off itself', (made: Record<string, unknown>) => { made['write'] = () => undefined; made['page'] = { left: 0.6, top: 0.1, right: 0.4, bottom: 0.9, lines: 12, spacing: 0.1 } }, 'its page is not a part of itself'],
    ['a page and no way to write', (made: Record<string, unknown>) => { made['page'] = { left: 0.1, top: 0.1, right: 0.9, bottom: 0.9, lines: 12, spacing: 0.1 } }, 'it has a page and no way to be written on'],
  ])('fails something made with %s', (_what, change, fault) => {
    const fails = _what === 'nothing made'
      ? conformDecor(unvaried({ make: change }), AS_IT_COMES, { context: lent })
      : madeWrong(change as (made: Record<string, unknown>) => void)
    expect(fails).toEqual([`pen: fixture "as it comes": ${fault}`, `pen: made with no props: ${fault}`])
  })

  it('fails something made that has fields to vary and no set', () => {
    const unset = (): Record<string, unknown> => { const made = good() as unknown as Record<string, unknown>; delete made['set']; return made }
    expect(conformDecor(wrong({ make: unset }), PEN_FIXTURES as readonly DecorFixture[], { context: lent })).toEqual([
      ...PEN_FIXTURES.map(fixture => `pen: fixture "${fixture.name}": its schema has fields and it has no set`),
      'pen: made with no props: its schema has fields and it has no set',
    ])
    // With nothing to vary there is nothing to set.
    expect(conformDecor(unvaried({ make: unset }), AS_IT_COMES, { context: lent })).toEqual([])
  })

  it('fails an artifact whose set cannot show anything it was not made with', () => {
    // It can be made every way, and set to what it already shows and nothing
    // else. Setting a fixture to its own props, which is all conformance once
    // did, would pass it.
    const fixed = (_context: DecorContext, props: PenProps = decorDefaults(PEN_PROPS)): DecorInstance => ({
      ...good(),
      set: (next: Record<string, unknown>) => {
        for (const [field, value] of Object.entries(next)) {
          if ((props as Record<string, unknown>)[field] !== value) throw new Error(`the ${field} is fixed`)
        }
      },
    })
    expect(conformDecor(wrong({ make: fixed }), PEN_FIXTURES as readonly DecorFixture[], { context: lent })).toEqual([
      'pen: fixture "as it comes" could not be set to fixture "oxblood, broad nib": the ink is fixed',
      'pen: fixture "oxblood, broad nib" could not be set to its defaults: the ink is fixed',
      'pen: fixture "engraved" could not be set to its defaults: the engraving is fixed',
    ])
  })

  it('looks an artifact over again after each set, since the room it takes may change', () => {
    // Capped, it is left taking no room at all.
    const shrinks = (): DecorInstance => {
      const made = good() as unknown as { extent: unknown; set: (next: Record<string, unknown>) => void }
      made.set = next => { if (next['capped'] === true) made.extent = { x: 0, y: 1, z: 1 } }
      return made as unknown as DecorInstance
    }
    expect(conformDecor(wrong({ make: shrinks }), PEN_FIXTURES as readonly DecorFixture[], { context: lent })).toEqual([
      'pen: fixture "as it comes", set to fixture "engraved": its extent is not a room it could take',
      'pen: fixture "oxblood, broad nib", set to fixture "engraved": its extent is not a room it could take',
      'pen: fixture "engraved", set back to itself: its extent is not a room it could take',
    ])
  })

  it('fails something made that cannot be stepped, set, written on or let go twice', () => {
    expect(madeWrong(made => { made['update'] = (_seconds: number, time: number) => { if (time > 0) throw new Error('the smoke stalled') } }, [{ name: 'later', at: 3 }]))
      .toEqual(['pen: fixture "later" could not be stepped: the smoke stalled'])
    // With nothing to vary, a set it does have is still called once, with what it shows.
    expect(madeWrong(made => { made['set'] = () => { throw new Error('no such ink') } }))
      .toEqual(['pen: fixture "as it comes" could not be set to itself: no such ink'])
    expect(madeWrong(made => {
      made['page'] = { left: 0.1, top: 0.1, right: 0.9, bottom: 0.9, lines: 12, spacing: 0.1 }
      made['write'] = () => { throw new Error('the ink ran') }
    }, [{ name: 'written', words: 'Padron 1964' }])).toEqual(['pen: fixture "written" could not be written on: the ink ran'])
    expect(madeWrong(made => {
      let gone = false
      made['dispose'] = () => { if (gone) throw new Error('already gone'); gone = true }
    })).toEqual([
      'pen: fixture "as it comes" could not be let go a second time: already gone',
      'pen: the second made could not be let go a second time: already gone',
      'pen: the first made could not be let go a second time: already gone',
    ])
  })

  it('steps a fixture at the moment its picture is taken', () => {
    const times: number[] = []
    const record = (made: Record<string, unknown>): void => { made['update'] = (_seconds: number, time: number) => { times.push(time) } }
    expect(madeWrong(record, [{ name: 'its own moment', at: 3 }, { name: 'the artifact\'s moment' }])).toEqual([])
    expect(times).toEqual([0, 3, 0, 0])
    times.length = 0
    expect(conformDecor(
      unvaried({ still: { at: 6 }, make: () => { const made = good() as unknown as Record<string, unknown>; record(made); return made } }),
      [{ name: 'the artifact\'s moment' }], { context: lent },
    )).toEqual([])
    expect(times).toEqual([0, 6])
  })

  it('fails an artifact whose makes share one thing', () => {
    const one = good()
    expect(conformDecor(unvaried({ make: () => one }), AS_IT_COMES, { context: lent }))
      .toEqual(['pen: two makes share one node; each make is a separate thing'])
  })

  it('hands a written fixture its words', () => {
    const written: string[] = []
    expect(madeWrong(made => {
      made['page'] = { left: 0.1, top: 0.1, right: 0.9, bottom: 0.9, lines: 12, spacing: 0.1 }
      made['write'] = (words: string) => { written.push(words) }
    }, [{ name: 'empty', words: '' }, { name: 'written', words: 'Padron 1964\nBurn: even' }, { name: 'unwritten' }])).toEqual([])
    expect(written).toEqual(['', 'Padron 1964\nBurn: even'])
  })

  // ── version 3: the notices a frame gives, and the named acts ──

  it('types the notices and the acts as version 3 adds them, each optional', () => {
    expectTypeOf<DecorInstance['hovered']>().toEqualTypeOf<((on: boolean) => void) | undefined>()
    expectTypeOf<DecorInstance['carried']>().toEqualTypeOf<((on: boolean) => void) | undefined>()
    expectTypeOf<DecorInstance['acts']>().toEqualTypeOf<readonly DecorAct[] | undefined>()
    expectTypeOf<DecorAct['run']>().returns.toEqualTypeOf<DecorAsk | void>()
    // An act as the cigar wrote one before the contract had them is one.
    interface CigarShaped { readonly key: string; readonly label: string; ready(): boolean; run(): void }
    expectTypeOf<CigarShaped>().toExtend<DecorAct>()
  })

  it('gives each notice it takes, on and off, stepped between, and passes it', () => {
    const told: string[] = []
    expect(madeWrong(made => {
      made['hovered'] = (on: boolean) => { told.push(`hovered ${on}`) }
      made['carried'] = (on: boolean) => { told.push(`carried ${on}`) }
      made['update'] = (_seconds: number, time: number) => { told.push(`update ${time}`) }
    }, [{ name: 'later', at: 3 }])).toEqual([])
    // The fixture: stepped, handled; then the two makes with no props, never handled.
    expect(told).toEqual([
      'update 0', 'update 3',
      'hovered true', 'carried true', 'update 3', 'carried false', 'hovered false', 'update 3',
    ])
    // One notice alone is given alone.
    const carried: boolean[] = []
    expect(madeWrong(made => { made['carried'] = (on: boolean) => { carried.push(on) } })).toEqual([])
    expect(carried).toEqual([true, false])
  })

  it('fails a notice it cannot take, or one that is not a notice', () => {
    expect(madeWrong(made => { made['carried'] = () => { throw new Error('dropped it') } }))
      .toEqual(['pen: fixture "as it comes" could not be told it is handled: dropped it'])
    expect(madeWrong(made => { made['hovered'] = true })).toEqual([
      'pen: fixture "as it comes": its hovered is not a notice it can be given',
      'pen: made with no props: its hovered is not a notice it can be given',
    ])
  })

  /** A named act, as an artifact states one. */
  const act = (over: Record<string, unknown> = {}): Record<string, unknown> =>
    ({ key: key('pen', 'act', 'ink'), label: 'Change the ink', ready: () => true, run: () => undefined, ...over })

  it('asks each act whether it can be done, and never does one', () => {
    let asked = 0, done = 0
    const acts = [
      act({ ready: () => { asked++; return false }, run: () => { done++ } }),
      act({ key: key('pen', 'act', 'nib'), ready: undefined, run: () => { done++; return 'write' } }),
    ]
    expect(madeWrong(made => { made['acts'] = acts }, [{ name: 'one' }, { name: 'two' }])).toEqual([])
    expect(asked).toBe(2)
    expect(done).toBe(0)
  })

  it.each([
    ['acts that are not a list', { first: act() }, 'its acts are not a list'],
    ['an act keyed elsewhere', [act({ key: 'pen.ink' })], 'an act of it is not keyed under journal.'],
    ['an act with no key', [act({ key: undefined })], 'an act of it is not keyed under journal.'],
    ['an act that is nothing', [null], 'an act of it is not keyed under journal.'],
    ['an act with no words', [act({ label: ' ' })], 'its act "journal.pen.act.ink" has no words'],
    ['an act with no way to be done', [act({ run: 'change it' })], 'its act "journal.pen.act.ink" has no way to be done'],
    ['an act that cannot say whether it can be done', [act({ ready: true })], 'its act "journal.pen.act.ink" cannot say whether it can be done'],
    ['two acts under one key', [act(), act({ label: 'Again' })], 'two of its acts are keyed "journal.pen.act.ink"'],
  ])('fails %s', (_what, acts, fault) => {
    expect(madeWrong(made => { made['acts'] = acts })).toEqual([`pen: fixture "as it comes": ${fault}`, `pen: made with no props: ${fault}`])
  })

  it('fails an act that cannot say whether it can be done when asked', () => {
    expect(madeWrong(made => { made['acts'] = [act({ ready: () => { throw new Error('no ash') } })] }))
      .toEqual(['pen: fixture "as it comes" could not say whether its act "journal.pen.act.ink" can be done: no ash'])
    expect(madeWrong(made => { made['acts'] = [act({ ready: () => 'yes' })] }))
      .toEqual(['pen: fixture "as it comes" could not say whether its act "journal.pen.act.ink" can be done: it answered yes'])
  })

  it('looks the acts over again after each set, since they may change', () => {
    const changes = (): DecorInstance => {
      const made = good() as unknown as { acts: unknown; set: (next: Record<string, unknown>) => void }
      made.acts = [act()]
      made.set = next => { if (next['capped'] === true) made.acts = [act({ run: undefined })] }
      return made as unknown as DecorInstance
    }
    expect(conformDecor(wrong({ make: changes }), PEN_FIXTURES as readonly DecorFixture[], { context: lent })).toEqual([
      'pen: fixture "as it comes", set to fixture "engraved": its act "journal.pen.act.ink" has no way to be done',
      'pen: fixture "oxblood, broad nib", set to fixture "engraved": its act "journal.pen.act.ink" has no way to be done',
      'pen: fixture "engraved", set back to itself: its act "journal.pen.act.ink" has no way to be done',
    ])
  })

  /** A pen that keeps the contract until it is capped, and is then left
   *  wrong in one way by its own set. */
  const brokenByCapping = (leave: (made: Record<string, unknown>) => void, before: (made: Record<string, unknown>) => void = () => undefined) => (): DecorInstance => {
    const made = good() as unknown as Record<string, unknown>
    before(made)
    made['set'] = (next: Record<string, unknown>) => { if (next['capped'] === true) leave(made) }
    return made as unknown as DecorInstance
  }
  /** What each fixture of the pen is told when capping leaves it wrong. */
  const leftWrong = (fault: string): string[] => [
    `pen: fixture "as it comes", set to fixture "engraved": ${fault}`,
    `pen: fixture "oxblood, broad nib", set to fixture "engraved": ${fault}`,
    `pen: fixture "engraved", set back to itself: ${fault}`,
  ]

  it.each([
    ['acts that are nothing but a hole', [null], 'an act of it is not keyed under journal.'],
    ['acts that are not a list', {}, 'its acts are not a list'],
    ['acts that are words', 'puff', 'its acts are not a list'],
  ])('says what a set left wrong, and never throws, when it leaves %s', (_what, acts, fault) => {
    const make = brokenByCapping(made => { made['acts'] = acts }, made => { made['acts'] = [act()] })
    let fails: string[] = []
    expect(() => { fails = conformDecor(wrong({ make }), PEN_FIXTURES as readonly DecorFixture[], { context: lent }) }).not.toThrow()
    expect(fails).toEqual(leftWrong(fault))
  })

  it('asks nothing more of a fixture a set left in no known state', () => {
    // A set that leaves a notice that is not one is said once, not again as
    // a notice that could not be given.
    const unnoticed = brokenByCapping(made => { made['hovered'] = 'over' }, made => { made['hovered'] = () => undefined })
    expect(conformDecor(wrong({ make: unnoticed }), PEN_FIXTURES as readonly DecorFixture[], { context: lent }))
      .toEqual(leftWrong('its hovered is not a notice it can be given'))
    // A set that threw: not handled, its acts not asked, not written on.
    let told = 0, asked = 0, written = 0
    const thrown = (): DecorInstance => {
      const made = good() as unknown as Record<string, unknown>
      made['carried'] = () => { told++ }
      made['acts'] = [act({ ready: () => { asked++; return true } })]
      made['page'] = { left: 0.1, top: 0.1, right: 0.9, bottom: 0.9, lines: 12, spacing: 0.1 }
      made['write'] = () => { written++ }
      made['set'] = () => { throw new Error('the cap jammed') }
      return made as unknown as DecorInstance
    }
    expect(conformDecor(wrong({ make: thrown }), [{ name: 'capped', props: { capped: true }, words: 'Padron 1964' }], { context: lent }))
      .toEqual(['pen: fixture "capped" could not be set to its defaults: the cap jammed'])
    expect([told, asked, written]).toEqual([0, 0, 0])
  })
})

// ── a setting, run through its fixtures ───────────────────────────────

describe('conformSetting', () => {
  /** What is wrong with a setting, shown through the fake's own fixtures. */
  const roomFails = (setting: DecorSetting): string[] => conformSetting(setting, ROOM_FIXTURES)
  const NO_LAMP = 'lamp is not a lamp (a colour of the look by name, a strength above zero, somewhere to shine from)'

  it('passes a setting with light, ground, exposure, every anchor, its look, its traits and a fixture', () => {
    expect(roomFails(room)).toEqual([])
    expect(conformSetting(room, [{ name: 'empty', standing: {} }])).toEqual([])
    expect(roomFails(wrongRoom({ look: {}, traits: [], labelKey: undefined }))).toEqual([])
  })

  it('fails a setting with no fixtures, as an artifact with none fails', () => {
    expect(conformSetting(room, [])).toEqual(['spec-room: it has no fixtures'])
  })

  it('has, in the fake, an anchor for every role and for the shelf', () => {
    expect(Object.keys(ROOM_ANCHORS).sort()).toEqual([...DECOR_ANCHORS].sort())
    expect(DECOR_ANCHORS).toHaveLength(DECOR_ROLES.length + 1)
  })

  it.each([...DECOR_ANCHORS])('fails a setting with no anchor for "%s"', name => {
    expect(roomFails(without(name))).toEqual([`spec-room: it has no anchor for "${name}"`])
  })

  it('fails once for every anchor a setting lacks', () => {
    expect(roomFails(wrongRoom({ anchors: {} }))).toEqual(DECOR_ANCHORS.map(name => `spec-room: it has no anchor for "${name}"`))
    const fails = roomFails(wrongRoom({ anchors: undefined }))
    expect(fails).toContain('spec-room: it has no anchors')
    for (const name of DECOR_ANCHORS) expect(fails).toContain(`spec-room: it has no anchor for "${name}"`)
  })

  it('does not take an inherited name for an anchor', () => {
    const anchors: Record<string, unknown> = Object.create(ROOM_ANCHORS)
    expect(roomFails(wrongRoom({ anchors }))).toContain('spec-room: it has no anchors')
  })

  it('fails a shelf that holds one: what an anchor has no room for waits there', () => {
    const { step: _step, ...one } = ROOM_ANCHORS.shelf
    const cramped = wrongRoom({ anchors: { ...ROOM_ANCHORS, shelf: one } })
    const sentence = 'spec-room: its shelf has no step: what an anchor has no room for waits there, so it holds many'
    // Whatever the fixtures stand there, even nothing; and it is said once.
    expect(conformSetting(cramped, [{ name: 'empty', standing: {} }])).toEqual([sentence])
    expect(conformSetting(cramped, [{ name: 'one waiting', standing: { shelf: 1 } }])).toEqual([sentence])
    expect(roomFails(cramped)).toEqual([sentence])
    // Only the shelf: any other anchor may hold one, and what does not fit there waits on the shelf.
    for (const name of DECOR_ROLES) {
      const { step: _gone, ...single } = ROOM_ANCHORS[name]
      const fails = conformSetting(wrongRoom({ anchors: { ...ROOM_ANCHORS, [name]: single } }), [{ name: 'one of each', standing: { [name]: 1, shelf: 3 } }])
      expect(fails, name).toEqual([])
    }
  })

  it('holds a setting to its anchors at compile time too', () => {
    const { shelf: _shelf, ...roles } = ROOM_ANCHORS
    // @ts-expect-error a setting with no shelf is not a setting
    const lacking: DecorAnchors = roles
    expect(Object.keys(lacking)).not.toContain('shelf')
    expectTypeOf<keyof DecorAnchors>().toEqualTypeOf<DecorRole | 'shelf'>()
  })

  it.each([
    ['an anchor no role is called', { anchors: { ...ROOM_ANCHORS, humidor: ROOM_ANCHORS.prop } }, 'spec-room: it has an anchor "humidor" that no role or shelf is called'],
    ['an anchor with no room', { anchors: { ...ROOM_ANCHORS, press: { at: at(0, 0), room: { x: 0, y: 0.1 } } } }, 'spec-room: its anchor for "press" is not a place (a point, and room above zero)'],
    ['an anchor at no point', { anchors: { ...ROOM_ANCHORS, frame: { at: { x: 0, y: 0 }, room: { x: 0.1, y: 0.1 } } } }, 'spec-room: its anchor for "frame" is not a place (a point, and room above zero)'],
    ['an anchor that steps nowhere', { anchors: { ...ROOM_ANCHORS, seal: { ...ROOM_ANCHORS.seal, step: at(0, 0) } } }, 'spec-room: its anchor for "seal" steps nowhere'],
    ['no light', { light: undefined }, 'spec-room: it has no light'],
    ['no key lamp', { light: { fill: room.light.fill } }, 'spec-room: its light has no key lamp'],
    ['a lamp with no strength', { light: { key: { ...room.light.key, intensity: 0 } } }, `spec-room: its key ${NO_LAMP}`],
    ['a lamp shining from the middle', { light: { ...room.light, rim: { ...room.light.key, from: at(0, 0) } } }, `spec-room: its rim ${NO_LAMP}`],
    ['a lamp in a colour the look does not have', { light: { ...room.light, fill: { ...room.light.key, color: 'candle' } } }, `spec-room: its fill ${NO_LAMP}`],
    ['a lamp that writes a colour of its own', { light: { ...room.light, key: { ...room.light.key, color: TINT } } }, `spec-room: its key ${NO_LAMP}`],
    ['a lamp whose colour is a number', { light: { ...room.light, rim: { ...room.light.key, color: 2 ** 24 - 1 } } }, `spec-room: its rim ${NO_LAMP}`],
    ['a lamp named for something every record has', { light: { ...room.light, fill: { ...room.light.key, color: 'toString' } } }, `spec-room: its fill ${NO_LAMP}`],
    ['air that is not air', { light: { ...room.light, air: { sky: 'lightSky', ground: 'dusk', intensity: 1 } } }, 'spec-room: its air is not two colours of the look by name and a strength'],
    ['air that writes a colour of its own', { light: { ...room.light, air: { sky: TINT, ground: 'lightBounce', intensity: 1 } } }, 'spec-room: its air is not two colours of the look by name and a strength'],
    ['no ground', { ground: undefined }, 'spec-room: it has no ground (a colour of the look by name)'],
    ['a ground that writes a colour of its own', { ground: { color: TINT } }, 'spec-room: it has no ground (a colour of the look by name)'],
    ['no exposure', { exposure: 0 }, 'spec-room: it has no exposure'],
    ['no look stated', { look: undefined }, 'spec-room: it states no look overrides (one that changes nothing states none, as an empty record)'],
    ['a look override under a name the look does not have', { look: { 'ink.loud': TINT } }, 'spec-room: its look override "ink.loud" names no colour of the look'],
    ['a look override that is not a colour', { look: { inkLoud: 220 } }, 'spec-room: its look override "inkLoud" is not a colour (#rrggbb)'],
    ['a look override carrying code', { look: { inkLoud: () => TINT } }, 'spec-room: its look override "inkLoud" is not a colour (#rrggbb)'],
    ['no traits stated', { traits: undefined }, 'spec-room: it states no traits (one that asks for nothing states an empty list)'],
    ['traits that are not words', { traits: ['The View'] }, 'spec-room: its traits are not a list of words, each once'],
    ['a trait said twice', { traits: ['view', 'view'] }, 'spec-room: its traits are not a list of words, each once'],
    ['a name no tile could have', { name: 'Spec Room' }, 'Spec Room: its name is not a word a tile could be named'],
    ['no label', { label: '' }, 'spec-room: it has no label'],
    ['a key that is not the journal\'s', { labelKey: 'room-label' }, 'spec-room: its labelKey is not a key under journal.'],
    ['scenery that cannot be made', { make: 'a desk' }, 'spec-room: what it draws of itself is not a way to make it'],
  ])('fails a setting with %s', (_what, change, sentence) => {
    expect(roomFails(wrongRoom(change))).toEqual([sentence])
  })

  it('reads a lamp\'s colour through the room\'s look, so the lamp and the look cannot disagree', () => {
    // The fake writes two colours, both overrides. Everything else is a name.
    expectTypeOf<kit.DecorLamp['color']>().toEqualTypeOf<LookToken>()
    expectTypeOf<kit.DecorGround['color']>().toEqualTypeOf<LookToken>()
    expectTypeOf<kit.DecorLook>().toEqualTypeOf<Readonly<Partial<Record<LookToken, Hex>>>>()
    const look = lookWith(room.look)
    // A lamp the room does not override shines in the base look's colour.
    expect(look[room.light.key.color]).toBe(LOOK.lightKey)
    // One it does override shines in the override, and there is no second place to say otherwise.
    const warmer = lookWith({ ...room.look, [room.light.key.color]: TINT })
    expect(warmer[room.light.key.color]).toBe(TINT)
    expect(roomFails(wrongRoom({ look: { ...room.look, [room.light.key.color]: TINT } }))).toEqual([])
  })

  it('fails exactly the look overrides that lookWith would drop', () => {
    const offered: readonly (readonly [string, unknown])[] = [
      // Kept: a name the look has, a colour.
      ['inkLoud', TINT], ['smoke', TINT.toUpperCase()], ['lightKey', TINT],
      // A name the look does not have.
      ['ink.loud', TINT], ['background', TINT], ['motionSettle', 220], ['toString', TINT], ['constructor', TINT],
      // Not a colour.
      ['plate', 'red'], ['sunk', TINT.slice(0, 4)], ['alert', `${TINT}80`], ['gilt', 220], ['ground', null], ['shadow', `url(${TINT})`],
    ]
    const passed: string[] = []
    for (const [token, value] of offered) {
      // Laid over the base, a kept override is what the look then holds under that name.
      const kept = (lookWith({ [token]: value }) as Record<string, unknown>)[token] === value
      const fails = roomFails(wrongRoom({ look: { [token]: value } }))
      expect(fails.length === 0, `${token}: ${String(value)}`).toBe(kept)
      if (!fails.length) passed.push(token)
      else expect(fails, token).toEqual([expect.stringContaining(`spec-room: its look override "${token}" `)])
    }
    expect(passed).toEqual(['inkLoud', 'smoke', 'lightKey'])
    // And the fake's own overrides are all kept: the look it gives is the look it states.
    expect(lookWith(room.look)).toMatchObject(room.look)
  })

  it('fails an arrangement an anchor has no room for', () => {
    const fixtures = [
      { name: 'two sheets', standing: { surface: 2 } },
      { name: 'twin', standing: {} }, { name: 'twin', standing: {} },
      { name: 'nowhere', standing: { humidor: 1 } },
      { name: 'half a seal', standing: { seal: 0.5 } },
      { name: '' },
    ] as unknown as readonly DecorSettingFixture[]
    expect(conformSetting(room, fixtures)).toEqual([
      'spec-room: fixture "two sheets" stands 2 things at "surface", and that anchor holds one (the rest wait on the shelf, and are counted there)',
      'spec-room: two fixtures are called "twin"',
      'spec-room: fixture "nowhere" stands things at "humidor", which no role or shelf is called',
      'spec-room: fixture "half a seal" stands no count of things at "seal"',
      'spec-room: a fixture has no name',
    ])
  })

  it('makes, steps and lets go what the setting draws of itself, when lent the libraries', () => {
    let stepped = 0, gone = 0
    const drawn = wrongRoom({ make: () => ({ node: node(), update: () => { stepped++ }, dispose: () => { gone++ } }) })
    expect(conformSetting(drawn, ROOM_FIXTURES)).toEqual([])
    expect(stepped + gone).toBe(0)
    expect(conformSetting(drawn, ROOM_FIXTURES, { context: lent })).toEqual([])
    expect([stepped, gone]).toEqual([2, 2])
  })

  it('fails scenery that cannot be made, has no node, or cannot be let go twice', () => {
    const scenery = (make: unknown): string[] => conformSetting(wrongRoom({ make }), ROOM_FIXTURES, { context: lent })
    expect(scenery(() => { throw new Error('no desk') })).toEqual(['spec-room: what it draws of itself could not be made: no desk'])
    expect(scenery(() => ({ dispose: () => undefined }))).toEqual(['spec-room: what it draws of itself has no node'])
    expect(scenery(() => ({ node: node() }))).toEqual(['spec-room: what it draws of itself has no dispose'])
    expect(scenery(() => ({ node: node(), update: () => { throw new Error('stuck') }, dispose: () => undefined })))
      .toEqual(['spec-room: what it draws of itself could not be stepped: stuck'])
    let gone = false
    expect(scenery(() => ({ node: node(), dispose: () => { if (gone) throw new Error('already gone'); gone = true } })))
      .toEqual(['spec-room: what it draws of itself could not be let go, or not twice: already gone'])
  })

  // ── version 3: what a room sets out ──

  it('types what a room sets out as roles, and leaves it out of a room that sets out every role', () => {
    expectTypeOf<kit.DecorSettingRecord['setOut']>().toEqualTypeOf<readonly DecorRole[] | undefined>()
    expect(room.setOut).toBeUndefined()
  })

  it('passes a room that sets out some roles, none, or all, with the same fixtures in every arrangement', () => {
    // jwize's composition: the header, the cigar beside it, the sheet and the
    // pen; everything else waits on the shelf. Its fixtures are the full
    // desk's too: every role keeps its anchor, set out or not.
    const composed = wrongRoom({ setOut: ['header', 'beside-header', 'surface', 'tool'] })
    expect(roomFails(composed)).toEqual([])
    expect(roomFails(wrongRoom({ setOut: [] }))).toEqual([])
    expect(roomFails(wrongRoom({ setOut: [...DECOR_ROLES] }))).toEqual([])
  })

  it.each([
    ['a list that is not one', { setOut: 'header' }],
    ['the shelf, which is not a role', { setOut: ['header', 'shelf'] }],
    ['a word that is no role', { setOut: ['header', 'humidor'] }],
    ['a role said twice', { setOut: ['surface', 'surface'] }],
    ['a role that is not words', { setOut: [7] }],
  ])('fails a room that sets out %s', (_what, change) => {
    expect(roomFails(wrongRoom(change))).toEqual(['spec-room: what it sets out is not a list of roles, each once'])
  })
})

// ── the scene handle ──────────────────────────────────────────────────

describe('the scene handle', () => {
  it('is something a scene can implement and an artifact can be handed', async () => {
    const held: Record<string, (string | number | boolean)[]> = {}
    const told: string[] = []
    const kept: unknown[] = []
    const pictures = new Map([[SIG, new Blob(['a picture'])]])
    const scene: DecorScene = {
      version: DECOR_CONTRACT_VERSION,
      word: 'pen',
      anchor: 'shelf',
      level: 0,
      tier: 'mid',
      calm: true,
      // The look of the room it stands in: the base, with the room's overrides over it.
      look: lookWith(room.look),
      t: key => key,
      ask: ask => { told.push(ask) },
      hold: () => undefined,
      enter: () => false,
      back: () => undefined,
      draft: {
        read: word => held[word] ?? [],
        add: (word, value) => { if (!(held[word] ??= []).includes(value)) held[word].push(value) },
        remove: (word, value) => { held[word] = (held[word] ?? []).filter(other => other !== value) },
        set: (word, values) => { held[word] = [...values] },
        watch: () => () => undefined,
      },
      keep: props => { kept.push(props) },
      resource: async signature => pictures.get(signature) ?? null,
      watch: () => () => undefined,
    }
    // An artifact asks through its context, and stands when there is none.
    const inks: Hex[] = []
    const asking: DecorArtifact = {
      name: 'burn', label: 'burn', make: ({ scene: host }) => {
        host?.draft.add('burn', 'even')
        host?.draft.add('burn', 'even')
        host?.ask('use')
        host?.keep({ ink: 'black' })
        // It paints in the look it is handed, and in the base look when nothing hosts it.
        inks.push((host?.look ?? LOOK).inkLoud)
        return { node: node(), extent: { x: 1, y: 1, z: 1 }, update: () => undefined, dispose: () => undefined }
      },
    }
    asking.make({ ...lent, scene })
    asking.make(lent)
    expect(scene.draft.read('burn')).toEqual(['even'])
    expect(scene.draft.read('draw')).toEqual([])
    expect(told).toEqual(['use'])
    expect(kept).toEqual([{ ink: 'black' }])
    expect(scene.level).toBeLessThanOrEqual(DECOR_DEPTH_LIMIT)
    // The room's ink where the room overrides it, the base look's everywhere else.
    expect(inks).toEqual([TINT, LOOK.inkLoud])
    expect(scene.look.ground).toBe(LOOK.ground)
    expectTypeOf<DecorScene['look']>().toEqualTypeOf<Look>()
    // What a signature names is asked of the scene, and is nothing where the hive does not hold it.
    expect(await scene.resource(SIG)).toBe(pictures.get(SIG))
    expect(await scene.resource('b'.repeat(64))).toBeNull()
    expectTypeOf<DecorScene['resource']>().toEqualTypeOf<(signature: string) => Promise<Blob | null>>()
  })
})

// ── version 4: what the contract and the scene still owed the pilots (W2-CT) ──

describe('version 4 (W2-CT)', () => {
  /** A sheet that says what it painted, what it shows, and sets its own words. */
  const SHEET_PROPS = {
    title: { kind: 'text', default: '', max: 12, oneLine: true, cut: true },
    ink: { kind: 'choice', options: ['loud', 'red'], default: 'loud' },
  } as const satisfies DecorPropsSchema
  type SheetProps = DecorPropsOf<typeof SHEET_PROPS>
  const typeset = (words: string, invitation = ''): kit.DecorTypeset => {
    const text = words || invitation
    const lines = text ? text.split('\n').map((line, row, all) => {
      const start = all.slice(0, row).reduce((sum, one) => sum + one.length + 1, 0)
      return { start, end: start + line.length + 1, text: line, page: Math.floor(row / 2), row: row % 2, inset: 0, width: line.length, direction: 'ltr' as const, runs: [{ start, end: start + line.length, ink: 'inkLoud' }] }
    }) : []
    return {
      text, invitation: !words && !!invitation, measure: 40, line: 2, size: 1, tracking: 0, family: 'hand', italic: true, weight: 400,
      perPage: 2, pages: Math.max(1, Math.ceil(lines.length / 2)), lines, width: run => run.length,
      stroke: scale => Math.max(1.4, 0.7 / scale),
    }
  }
  const sheetWith = (change: Partial<DecorInstance<SheetProps>> = {}): DecorArtifactV2<typeof SHEET_PROPS> => ({
    name: 'sheet', label: 'a sheet', role: 'surface', schema: SHEET_PROPS, still: { at: 0 },
    make: (_context, given = decorDefaults(SHEET_PROPS)) => {
      let props = given
      let words = ''
      return {
        node: node(), extent: { x: 2, y: 3, z: 0.1 }, update: () => undefined, dispose: () => undefined,
        write: said => { words = said },
        get spoken() { return { title: props.title || 'Journal', date: '', datetime: '' } },
        get showing() { return props },
        page: { left: 0.1, top: 0.1, right: 0.9, bottom: 0.9, lines: 2, spacing: 0, typeset, show: () => undefined },
        set(next) { props = { ...props, ...next } },
        get words() { return words },
        ...change,
      } as DecorInstance<SheetProps>
    },
  })
  const SHEET_FIXTURES: readonly DecorFixture<typeof SHEET_PROPS>[] = [
    { name: 'blank' },
    { name: 'titled in red', props: { title: 'Padrón', ink: 'red' }, words: 'Padrón 1964\nFlavour: cedar\nmore' },
  ]

  it('added only what is optional, so what conformed before version 4 conforms now', () => {
    expect(DECOR_CONTRACT_VERSION).toBeGreaterThanOrEqual(4)
    expect(conformDecor(pen, PEN_FIXTURES, { context: lent })).toEqual([])
    expect(conformSetting(room, ROOM_FIXTURES)).toEqual([])
    // A context written before version 4 has no renderer, and still is one.
    expectTypeOf<DecorContext['renderer']>().toEqualTypeOf<import('pixi.js').Renderer | undefined>()
    expectTypeOf<DecorScene['locale']>().toEqualTypeOf<string | undefined>()
    expectTypeOf<DecorScene['pixelsPerUnit']>().toEqualTypeOf<number | undefined>()
  })

  it('takes an artifact that says what it painted, what it shows, and how its page sets and turns its words', () => {
    expect(conformDecor(sheetWith(), SHEET_FIXTURES, { context: lent })).toEqual([])
  })

  it('refuses words that are not words, props that are not props, and a page that cannot set or turn', () => {
    const fails = (change: Record<string, unknown>): string[] => conformDecor(sheetWith(change as never), SHEET_FIXTURES, { context: lent })
    expect(fails({ spoken: { title: 3 } })).toContain('sheet: fixture "blank": what it says it painted is not words')
    expect(fails({ showing: { title: {} } })).toContain('sheet: fixture "blank": what it says it shows is not props')
    expect(fails({ page: { left: 0.1, top: 0.1, right: 0.9, bottom: 0.9, lines: 2, spacing: 0, typeset: 'lines' } }))
      .toContain('sheet: fixture "blank": its page\'s typeset is not a way to ask it')
    // Says it shows something it was never set to.
    const stuck = fails({ showing: { title: 'stuck', ink: 'loud' } })
    expect(stuck.some(fault => /it says it shows title otherwise than it was set/.test(fault))).toBe(true)
    // A page whose lines fall on no page it has.
    const lost = fails({ page: { left: 0.1, top: 0.1, right: 0.9, bottom: 0.9, lines: 2, spacing: 0, typeset: (words: string) => ({ ...typeset(words), lines: [{ ...typeset('a').lines[0]!, page: 7 }] }) } })
    expect(lost.some(fault => /could not set its words: a line it set is on no page it has/.test(fault))).toBe(true)
    // A pen that goes over its letters by no width at all.
    const weightless = fails({ page: { left: 0.1, top: 0.1, right: 0.9, bottom: 0.9, lines: 2, spacing: 0, typeset: (words: string) => ({ ...typeset(words), stroke: () => -1 }) } })
    expect(weightless.some(fault => /could not set its words: how heavy its pen goes is not a width/.test(fault))).toBe(true)
  })

  it('takes a title on one line and cut to its length, where the field says so, and still refuses where it does not', () => {
    const read = decorProps(SHEET_PROPS, { title: '  Padrón\n1964   Anniversary  ' })
    expect(read.refused).toEqual([])
    expect(read.props.title).toBe('Padrón 1964 ')
    // Never inside a letter: a pair cut in half is cut before it.
    expect(decorProps(SHEET_PROPS, { title: `${'a'.repeat(11)}😀` }).props.title).toBe('a'.repeat(11))
    // The pen's engraving says neither, and is refused as before.
    expect(decorProps(PEN_PROPS, { engraving: 'J.\nW.' }).refused).toEqual([{ field: 'engraving', why: 'shape' }])
    expect(decorProps(PEN_PROPS, { engraving: 'x'.repeat(25) }).refused).toEqual([{ field: 'engraving', why: 'range' }])
    expect(conformDecor(wrong({ schema: { ...PEN_PROPS, engraving: { kind: 'text', default: '', oneLine: 'yes' } } }), PEN_FIXTURES))
      .toContain('pen: the field "engraving" says how it takes words in something that is not yes or no')
  })

  it('holds one at each place an anchor names, and the rest wait on the shelf', () => {
    const fanned = { ...ROOM_ANCHORS, seal: { at: at(0.42, 0.2), room: { x: 0.04, y: 0.04 }, places: [at(0.4, 0.2), at(0.45, 0.17), at(0.41, 0.12)] } }
    expect(kit.anchorHolds(fanned.seal)).toBe(3)
    expect(kit.anchorHolds(ROOM_ANCHORS.seal)).toBe(Infinity)
    expect(kit.anchorHolds(ROOM_ANCHORS.header)).toBe(1)
    const fixtures: readonly DecorSettingFixture[] = [{ name: 'three seals', standing: { seal: 3 } }]
    expect(conformSetting(wrongRoom({ anchors: fanned }), fixtures)).toEqual([])
    expect(conformSetting(wrongRoom({ anchors: fanned }), [{ name: 'four seals', standing: { seal: 4 } }]))
      .toContain('spec-room: fixture "four seals" stands 4 things at "seal", and that anchor names 3 places (the rest wait on the shelf, and are counted there)')
    expect(conformSetting(wrongRoom({ anchors: { ...fanned, seal: { ...fanned.seal, places: [] } } }), fixtures))
      .toContain('spec-room: its anchor for "seal" names places that are not points')
  })

  it('takes a decision back out of the page\'s words by any way it is said, and a line left empty with it', () => {
    const words = 'Padrón 1964\nFlavour: cedar, Leather\nBurn: even'
    expect(kit.unwriteAspect(words, 'flavour', 'leather')).toBe('Padrón 1964\nFlavour: cedar\nBurn: even')
    expect(kit.unwriteAspect(words, 'Flavour', ['wood-cedar', 'Cedar'])).toBe('Padrón 1964\nFlavour: Leather\nBurn: even')
    expect(kit.unwriteAspect(words, 'burn', 'even')).toBe('Padrón 1964\nFlavour: cedar, Leather')
    expect(kit.unwriteAspect(words, 'draw', 'easy')).toBe(words)
    expect(kit.unwriteAspect(words, 'flavour', 'pepper')).toBe(words)
    // The name is the first line, when it is the name.
    expect(kit.unwriteAspect(words, 'cigar', 'padrón 1964', true)).toBe('Flavour: cedar, Leather\nBurn: even')
    expect(kit.unwriteAspect(words, 'cigar', 'other', true)).toBe(words)
    // What writeAspect puts in, unwriteAspect takes out.
    const written = kit.writeAspect('Padrón 1964', 'Strength', 'medium')
    expect(kit.unwriteAspect(written, 'Strength', 'medium')).toBe('Padrón 1964')
  })
})

// ── version 5: seats, one artifact holding another (W3-R01) ───────────

describe('version 5: seats (W3-R01)', () => {
  /** A tray: the pen's shape, lending two places, and what it was told. */
  const TRAY_SEATS: readonly DecorSeat[] = [
    { name: 'groove', at: at(-3, 0, 0.4), room: { x: 6, y: 1 }, roles: ['tool'] },
    { name: 'rest', at: at(3, 1, 0.4), room: { x: 5, y: 1.2 }, right: at(0, 2, 0), up: at(0, 0, 1), by: { y: -1 }, words: ['cigar'] },
    { name: 'well', at: at(0, -1, 0), room: { x: 1, y: 1 }, asks: { word: 'ink', props: { colour: 'sepia', full: true, parts: 3 } } },
  ]
  interface TrayLog { told: string[]; pressed: number }
  const trayWith = (seats: unknown = TRAY_SEATS, change: Record<string, unknown> = {}, log: TrayLog = { told: [], pressed: 0 }): DecorArtifact => ({
    ...pen,
    name: 'tray',
    role: 'prop',
    make: ((context: DecorContext, props?: PenProps) => ({
      ...penMaker({ shown: [], made: 0, gone: 0 })(context, props),
      seats,
      seated: (seat: string, guest: string | null) => { log.told.push(`${seat} ${guest}`) },
      tapSeat: () => { log.pressed++ },
      ...change,
    })) as never,
  }) as unknown as DecorArtifact
  const fails = (seats: unknown, change: Record<string, unknown> = {}): string[] =>
    conformDecor(trayWith(seats, change), PEN_FIXTURES as never, { context: lent })
  const seat = (change: Record<string, unknown>): unknown[] => [{ name: 'place', at: at(0, 0), room: { x: 1, y: 1 }, ...change }]
  const said = (what: string): string => `tray: fixture "as it comes": its seat "place" ${what}`

  it('added only what is optional, so what conformed to version 4 conforms as it is', () => {
    expect(DECOR_CONTRACT_VERSION).toBeGreaterThanOrEqual(5)
    // The pen offers no seat, takes no notice of one, and is an artifact still.
    expect(conformDecor(pen, PEN_FIXTURES, { context: lent })).toEqual([])
    expect(conformSetting(room, ROOM_FIXTURES)).toEqual([])
    expectTypeOf<DecorInstance['seats']>().toEqualTypeOf<readonly DecorSeat[] | undefined>()
    expectTypeOf<DecorInstance['seated']>().toEqualTypeOf<((seat: string, guest: string | null) => void) | undefined>()
    expectTypeOf<DecorInstance['tapSeat']>().toEqualTypeOf<((seat: string) => DecorAsk | void) | undefined>()
    expectTypeOf<DecorScene['seat']>().toEqualTypeOf<{ readonly host: string; readonly name: string } | undefined>()
    // A seat is a place and its room; everything else about it may be left out.
    expectTypeOf<{ name: string; at: DecorPoint; room: { x: number; y: number } }>().toMatchTypeOf<DecorSeat>()
    for (const name of ['seatTakes', 'isDecorSeat']) expect(kit, name).toHaveProperty(name)
  })

  it('takes an artifact that lends places, tells it each was filled and emptied, makes no guest and presses nothing', () => {
    const log: TrayLog = { told: [], pressed: 0 }
    expect(conformDecor(trayWith(TRAY_SEATS, {}, log), PEN_FIXTURES as never, { context: lent })).toEqual([])
    // For each fixture: every seat filled (a seat that asks, with its own
    // word), then every seat emptied.
    expect(log.told.slice(0, 6)).toEqual(['groove guest', 'rest guest', 'well ink', 'groove null', 'rest null', 'well null'])
    expect(log.told).toHaveLength(6 * PEN_FIXTURES.length)
    expect(log.pressed).toBe(0)
    // Stated only, nothing is made and nothing is told.
    const quiet: TrayLog = { told: [], pressed: 0 }
    expect(conformDecor(trayWith(TRAY_SEATS, {}, quiet), PEN_FIXTURES as never)).toEqual([])
    expect(quiet.told).toEqual([])
    // One that lends places and takes no notice of them conforms too.
    expect(fails(TRAY_SEATS, { seated: undefined, tapSeat: undefined })).toEqual([])
    expect(fails([])).toEqual([])
  })

  it('refuses a seat that is no place a frame could fill, each by name', () => {
    expect(fails('groove')).toContain('tray: fixture "as it comes": its seats are not a list')
    expect(fails([null])).toContain('tray: fixture "as it comes": a seat of it is not a seat')
    expect(fails([{ at: at(0, 0), room: { x: 1, y: 1 } }])).toContain('tray: fixture "as it comes": a seat of it is not called by a word')
    expect(fails(seat({ name: 'Two Words' }))).toContain('tray: fixture "as it comes": its seat "Two Words" is not called by a word')
    expect(fails([...seat({}), ...seat({})])).toContain('tray: fixture "as it comes": two of its seats are called "place"')
    expect(fails(seat({ at: { x: 0, y: 0 } }))).toContain(said('has no place on its host'))
    expect(fails(seat({ at: at(0, Infinity) }))).toContain(said('has no place on its host'))
    for (const room of [undefined, { x: 1 }, { x: 0, y: 1 }, { x: 1, y: -2 }, { x: NaN, y: 1 }]) {
      expect(fails(seat({ room })), JSON.stringify(room)).toContain(said('has no room a guest could take'))
    }
    expect(fails(seat({ right: at(0, 0, 0) }))).toContain(said("says its guest's right in no way it could point"))
    expect(fails(seat({ up: 'out' }))).toContain(said("says its guest's up in no way it could point"))
    // Up along its right, said or left to the host's own.
    expect(fails(seat({ right: at(2, 0), up: at(-5, 0) }))).toContain(said("says its guest's up along its right"))
    expect(fails(seat({ right: at(0, 3) }))).toContain(said("says its guest's up along its right"))
    expect(fails(seat({ up: at(1, 0) }))).toContain(said("says its guest's up along its right"))
    for (const by of [{ y: -2 }, { x: 1.5 }, { z: 'back' }, 'under']) {
      expect(fails(seat({ by })), JSON.stringify(by)).toContain(said('is taken by no point of its guest'))
    }
    for (const words of [[], ['Cigar'], 'cigar', [3]]) {
      expect(fails(seat({ words })), JSON.stringify(words)).toContain(said('takes words that are not a list of words'))
    }
    for (const roles of [[], ['holder'], 'seal']) {
      expect(fails(seat({ roles })), JSON.stringify(roles)).toContain(said('takes roles that are not a list of the roles'))
    }
    expect(fails(seat({ asks: {} }))).toContain(said('asks for no word'))
    expect(fails(seat({ asks: 'cigar' }))).toContain(said('asks for no word'))
    expect(fails(seat({ asks: { word: 'cigar', props: { make: () => 1 } } }))).toContain(said('asks for its guest with what is not props'))
    expect(fails(seat({ asks: { word: 'cigar', props: ['churchill'] } }))).toContain(said('asks for its guest with what is not props'))
  })

  it('refuses notices that cannot be given, and answers a fault where its seats will not be read', () => {
    expect(fails(TRAY_SEATS, { seated: 'yes' })).toContain('tray: fixture "as it comes": its seated is not a notice it can be given')
    expect(fails(TRAY_SEATS, { tapSeat: true })).toContain('tray: fixture "as it comes": its tapSeat is not a way to press what it asked for')
    const unread = { get seats(): never { throw new Error('not today') } }
    const made = (context: DecorContext, props?: PenProps) => Object.defineProperties(penMaker({ shown: [], made: 0, gone: 0 })(context, props), Object.getOwnPropertyDescriptors(unread))
    expect(() => conformDecor({ ...pen, make: made } as never, PEN_FIXTURES, { context: lent })).not.toThrow()
    expect(conformDecor({ ...pen, make: made } as never, PEN_FIXTURES, { context: lent }))
      .toContain('pen: fixture "as it comes": its seats could not be read (not today)')
    // A notice that throws is said, and the rest is still looked over.
    const thrown = fails(TRAY_SEATS, { seated: () => { throw new Error('full') } })
    expect(thrown).toContain('tray: fixture "as it comes" could not be told its seats were filled: full')
  })

  it('looks its seats over again after every set, since a set may move one', () => {
    let broken = false
    const moving = {
      get seats() { return broken ? [{ name: 'groove', at: at(0, 0), room: { x: 0, y: 0 } }] : TRAY_SEATS },
      set() { broken = true },
    }
    const made = (context: DecorContext, props?: PenProps) => {
      broken = false
      return Object.defineProperties(penMaker({ shown: [], made: 0, gone: 0 })(context, props), Object.getOwnPropertyDescriptors(moving))
    }
    const faults = conformDecor({ ...pen, make: made } as never, PEN_FIXTURES, { context: lent })
    expect(faults.some(fault => /^pen: fixture "as it comes", set to .*: its seat "groove" has no room a guest could take$/.test(fault))).toBe(true)
  })

  it('reads what a seat takes one way: its words, its roles, anything where it says neither, nothing where it asks', () => {
    const cigar = { word: 'cigar', role: 'beside-header' as DecorRole }
    expect(kit.seatTakes({}, cigar)).toBe(true)
    expect(kit.seatTakes({ words: ['cigar'] }, cigar)).toBe(true)
    expect(kit.seatTakes({ words: ['pen'] }, cigar)).toBe(false)
    expect(kit.seatTakes({ roles: ['beside-header'] }, cigar)).toBe(true)
    expect(kit.seatTakes({ roles: ['seal'] }, cigar)).toBe(false)
    // Either names it.
    expect(kit.seatTakes({ words: ['pen'], roles: ['beside-header'] }, cigar)).toBe(true)
    expect(kit.seatTakes({ words: ['cigar'], roles: ['seal'] }, cigar)).toBe(true)
    // A word is never read as a role, nor a role as a word.
    expect(kit.seatTakes({ words: ['seal'] }, { word: 'flavour', role: 'seal' })).toBe(false)
    expect(kit.seatTakes({ roles: ['seal'] }, { word: 'seal' })).toBe(false)
    // A seat that asks for its own guest takes no other, whatever else it says.
    expect(kit.seatTakes({ asks: { word: 'cigar' } }, cigar)).toBe(false)
    expect(kit.seatTakes({ asks: { word: 'cigar' }, words: ['cigar'] }, cigar)).toBe(false)
  })

  it('says whether a seat is one a frame can fill', () => {
    for (const one of TRAY_SEATS) expect(kit.isDecorSeat(one), one.name).toBe(true)
    expect(kit.isDecorSeat({ name: 'place', at: at(0, 0), room: { x: 1, y: 1 } })).toBe(true)
    for (const not of [null, 'place', [], { name: 'place' }, { name: 'place', at: at(0, 0), room: { x: 1, y: 0 } },
      { name: 'place', at: at(0, 0), room: { x: 1, y: 1 }, right: at(1, 0), up: at(1, 0) }, { name: 'place', at: at(0, 0), room: { x: 1, y: 1 }, roles: ['holder'] }]) {
      expect(kit.isDecorSeat(not), JSON.stringify(not)).toBe(false)
    }
  })
})

// ── version 6: an answer's own picture (the one look) ─────────────────

describe('version 6: the pictures of an aspect\'s answers', () => {
  /** A canvas nothing is drawn on, and what was asked of it. */
  const painted = (ask: AnswerPictureAsk): PaintCanvas =>
    ({ canvas: { width: ask.width, height: ask.height }, ctx: {} }) as unknown as PaintCanvas
  /** Pictures as an artifact offers them: two answers with a row, one of
   *  them shipped, each painted a row of the canvas at a step. */
  const ROWS: Readonly<Record<string, { readonly still: string | null; readonly rough: number }>> = {
    'oily': { still: SIG, rough: 0.4 },
    'dry': { still: null, rough: 0.56 },
  }
  const steps = { taken: 0 }
  const pictures: AnswerPictures = {
    has: (id, like) => Object.hasOwn(ROWS, id) || (like !== undefined && Object.hasOwn(ROWS, like)),
    still: id => (Object.hasOwn(ROWS, id) ? ROWS[id]!.still : null),
    source: ask => ({
      painter: 'spec.answer', version: 1, row: ROWS[Object.hasOwn(ROWS, ask.id) ? ask.id : ask.like ?? '']?.rough ?? null,
      seed: ask.seed, width: ask.width, height: ask.height, ink: ask.look.inkLoud, told: ask.read?.('wrapper').map(String) ?? [],
    }),
    *paint(ask) {
      for (let row = 0; row < 3; row++) { steps.taken++; yield }
      return painted(ask)
    },
  }
  const ask = (change: Partial<AnswerPictureAsk> = {}): AnswerPictureAsk => ({ id: 'oily', seed: 7, width: 92, height: 46, look: LOOK, ...change })
  /** A seal whose aspect offers these as its pictures. */
  const pictured = (offered: unknown): DecorArtifact => ({
    ...pen,
    name: 'finish',
    role: 'seal',
    aspect: { part: 'Finish', choices: () => [{ label: 'Oily', id: 'oily' }], pictures: offered },
  }) as unknown as DecorArtifact

  it('is version 6: the one addition is optional, so what conformed to version 5 conforms as it is', () => {
    expect(DECOR_CONTRACT_VERSION).toBe(6)
    expect(conformDecor(pen, PEN_FIXTURES, { context: lent })).toEqual([])
    expect(conformSetting(room, ROOM_FIXTURES)).toEqual([])
    // An aspect that pictures nothing is an aspect, as every one was.
    expectTypeOf<{ part: string; choices(): readonly kit.DecorChoice[] }>().toMatchTypeOf<DecorAspect>()
    expectTypeOf<DecorAspect['pictures']>().toEqualTypeOf<AnswerPictures | undefined>()
    expect(conformDecor(pictured(undefined), PEN_FIXTURES as never, { context: lent })).toEqual([])
    expect(kit).toHaveProperty('isAnswerPictures')
  })

  it('types the ask and the four ways to ask', () => {
    // Which answer, whose entry, how much room, in which look: the rest may be left out.
    expectTypeOf<{ id: string; seed: number; width: number; height: number; look: Look }>().toMatchTypeOf<AnswerPictureAsk>()
    expectTypeOf<AnswerPictureAsk['like']>().toEqualTypeOf<string | undefined>()
    expectTypeOf<AnswerPictureAsk['read']>().toEqualTypeOf<((word: string) => readonly DecorValue[]) | undefined>()
    expectTypeOf<AnswerPictures['has']>().toEqualTypeOf<(id: string, like?: string) => boolean>()
    expectTypeOf<AnswerPictures['still']>().toEqualTypeOf<(id: string) => string | null>()
    expectTypeOf<AnswerPictures['source']>().toEqualTypeOf<(ask: AnswerPictureAsk) => DecorSource>()
    expectTypeOf<AnswerPictures['paint']>().toEqualTypeOf<(ask: AnswerPictureAsk) => Spread<PaintCanvas>>()
    // A scene's draft is what an ask reads the entry by.
    expectTypeOf<DecorScene['draft']['read']>().toMatchTypeOf<NonNullable<AnswerPictureAsk['read']>>()
  })

  it('takes an artifact whose aspect pictures its answers, and paints nothing to check it', () => {
    steps.taken = 0
    expect(conformDecor(pictured(pictures), PEN_FIXTURES as never, { context: lent })).toEqual([])
    expect(conformDecor(pictured(pictures), PEN_FIXTURES as never)).toEqual([])
    expect(steps.taken).toBe(0)
  })

  it('refuses pictures that are not a way to picture an answer', () => {
    const said = "finish: its aspect's pictures are not a way to picture an answer"
    const { paint: _paint, ...unpainted } = pictures
    for (const not of [null, 'leaf.webp', [], {}, unpainted, { ...pictures, still: SIG }, { ...pictures, has: true }]) {
      expect(conformDecor(pictured(not), PEN_FIXTURES as never), JSON.stringify(not)).toContain(said)
      expect(isAnswerPictures(not), JSON.stringify(not)).toBe(false)
    }
    expect(isAnswerPictures(pictures)).toBe(true)
    expect(isAnswerPictures(undefined)).toBe(false)
  })

  it('says whether an answer has a picture, by its own row or the one it is said to be like', () => {
    expect(pictures.has('oily')).toBe(true)
    expect(pictures.has('waxed')).toBe(false)
    // An answer someone added, said to be like a shipped one.
    expect(pictures.has('waxed', 'dry')).toBe(true)
    expect(pictures.has('waxed', 'glazed')).toBe(false)
    // The shipped picture is a signature or nothing: never bytes, never a name.
    expect(pictures.still('oily')).toBe(SIG)
    expect(pictures.still('dry')).toBeNull()
    expect(pictures.still('waxed')).toBeNull()
  })

  it('keys the painted picture by everything it is painted from: the same ask is the same, another entry is another', () => {
    const one = sourceSignature(pictures.source(ask()))
    expect(sourceSignature(pictures.source(ask()))).toBe(one)
    expect(sourceSignature(pictures.source(ask({ seed: 8 })))).not.toBe(one)
    expect(sourceSignature(pictures.source(ask({ width: 160, height: 80 })))).not.toBe(one)
    expect(sourceSignature(pictures.source(ask({ id: 'dry' })))).not.toBe(one)
    // The look it is shown in is part of it: another room's ink is another picture.
    expect(sourceSignature(pictures.source(ask({ look: lookWith({ inkLoud: TINT }) })))).not.toBe(one)
    // So is what else the entry holds, where the picture takes it on.
    expect(sourceSignature(pictures.source(ask({ read: () => ['maduro'] })))).not.toBe(one)
    // An added answer is its neighbour's row under its own seed: a neighbour, never a copy.
    expect(sourceSignature(pictures.source(ask({ id: 'waxed', like: 'dry', seed: 9 }))))
      .not.toBe(sourceSignature(pictures.source(ask({ id: 'dry', seed: 7 }))))
  })

  it('paints as work that can be put down: whole where nobody waits, a step at a time where somebody looks', () => {
    steps.taken = 0
    const made = whole(pictures.paint(ask()))
    expect(made.canvas.width).toBe(92)
    expect(steps.taken).toBe(3)
    // A clock that runs out at once: one step each time, and the picture on the last.
    steps.taken = 0
    const work = pictures.paint(ask({ width: 160, height: 80 }))
    let tick = 0
    const clock = (): number => tick++
    const turns: (ReturnType<typeof spend<PaintCanvas>>)[] = []
    for (let turn = 0; turn < 4; turn++) turns.push(spend(work, 0, clock))
    expect(turns.slice(0, 3)).toEqual([null, null, null])
    expect(turns[3]?.made.canvas.height).toBe(80)
    expect(steps.taken).toBe(3)
  })
})
