// revolucionstyle.com/decor/kit/decor-contract.spec.ts
//
// The artifact contract, version 3 (decor.ts, scene.ts), held to:
//
//   - version 1 is still inside it, under its old names, but for the one
//     name version 3 retired (`JOURNAL_TRAITS`), and whatever conformed to
//     version 2 conforms to version 3 as it is;
//   - what version 3 added (gate G1): the notices a frame gives what it
//     handles, an artifact's named acts, what a room sets out, and the
//     module a tile's settings document names (D-38), a signature only;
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
import * as kit from './decor.js'
import {
  DECOR_ANCHORS, DECOR_CONTRACT_VERSION, DECOR_DEPTH_LIMIT, DECOR_ROLES, DECOR_SETTINGS_SLOT,
  DECOR_SETTINGS_SLOT_DECLARATION, DECOR_SHELF, DecorRegistry,
  conformDecor, conformSetting, decorDefaults, decorProps, decorRole, decorWords, isDecorModule,
  type DecorAct, type DecorAnchors, type DecorArtifact, type DecorArtifactV2, type DecorAsk, type DecorContext, type DecorFixture,
  type DecorInstance, type DecorPoint, type DecorPropsOf, type DecorPropsSchema, type DecorRole,
  type DecorSetting, type DecorSettingFixture, type DecorSettingsDocument, type DecorSettingsRead,
} from './decor.js'
import type { DecorScene } from './scene.js'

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
    expect(DECOR_CONTRACT_VERSION).toBe(3)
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
