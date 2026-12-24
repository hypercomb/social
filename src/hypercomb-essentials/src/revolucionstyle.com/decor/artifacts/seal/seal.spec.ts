// revolucionstyle.com/decor/artifacts/seal/seal.spec.ts
//
// THE SEALS, AS AN ARTIFACT DIRECTORY (plan 5.1, package W1-23). One maker
// (seal-decor.ts) and one data file per seal (seals/<word>.ts), so a seal is
// changed by editing its own file. Each seal states what the contract asks (a
// role, a schema, a still, fixtures, its keys) and conforms; reads as it did
// before the carve, except where W1-23 changed it on purpose (its words come
// through its fragment, its answers carry ids, every seal is the look's name
// red, each presses a device of its own, and the flavour seal writes no
// flavour of its own); the bee offers the eight words
// as seals, in their order, and brings a seal's maker and data file only when
// the registry is asked to; and nothing in the directory reaches into another
// artifact.
//
// THE FLAVOUR SEAL OPENS THE WHEEL. Pressed or set down, it is handed through
// the choices seam (scene/seams/choices.ts) to the flavour wheel that already
// exists (`wheel:open`), which writes what it selects; the picker panel is
// never opened for the flavour word, and the seal itself names no flavour.
// (Its answers are the wheel's index read live: a debt declared in
// seals/flavour.ts until the scene hands the word on with none.)
//
// Conformance here is what is STATED. Making, stepping and letting go of a
// seal with a renderer (`conformDecor` with a lent context) is not run in
// this spec; the stills are the harness's (scripts/journal-harness). A seal
// IS made here with stand-ins for the libraries, in a stand-in room (W2-DESK
// fix round), to pin what its tag does: shown at rest only where its word is
// the look's smallest text or larger and nothing near lies over it, unfolded
// on a hover, away while carried, let go once.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EffectBus, I18N_IOC_KEY } from '@hypercomb/core'
import { DECOR_REGISTRY_KEY, DecorRegistry, conformDecor, decorRole, type DecorChoice, type DecorContext } from '../../kit/decor.js'
import type { DecorScene } from '../../kit/scene.js'
import { LOOK, MOTION, TYPE_FAMILY } from '../../look/journal-look.js'
import { FLAVOR_CATEGORIES, FLAVOUR_STARTER, FLAVOUR_WORD } from '../../../wheel/flavor-data.js'
import { fragmentProblems } from '../../../journal/words/assemble-words.mjs'
import { choiceLabelKey } from '../../../journal/choices/choice-list.js'
import { tuningOf } from '../../../journal/choices/choice-tuning.js'
import type { ValueId } from '../../../cigar/cigar-words.js'
import { CIGAR_VITOLAS } from '../../../cigar/cigar-form.js'
import VITOLA_STARTER from './seals/vitola-starter.json'
import { starterAnswers } from './seal-answers.js'
import { DEVICE_REACH, SEAL_FELL, SEAL_LAID, makeSeal, paintFace, sealDecor, type SealSpec } from './seal-decor.js'
import { SEAL_POSES, handSpan, poseAt, pressAt } from './seal-pose.js'
import {
  SEAL_TAG, SEAL_TAG_FLOOR_PX, SEAL_TAG_ONE_LINE, SEAL_TAG_SHADOW, paintSealTag, sealTagBreaks, sealTagWord, tagMiddle,
} from './seal-tag.js'
import { SEAL_WORD_KEYS, sealEnglish, sealWord } from './seal-words.js'
import { sealFixtures } from './seal.fixtures.js'
import { burnSeal } from './seals/burn.js'
import { drawSeal } from './seals/draw.js'
import { flavourSeal } from './seals/flavour.js'
import { humidorSeal } from './seals/humidor.js'
import { pairingSeal } from './seals/pairing.js'
import { strengthSeal } from './seals/strength.js'
import { vitolaSeal } from './seals/vitola.js'
import { wrapperSeal } from './seals/wrapper.js'
import FRAGMENT from './words/words.json'

// The picker panel, as the choices seam reaches it, counted: every opening
// is the real one, so a drawer that opens is a drawer on the page.
const drawers = vi.hoisted(() => ({ opened: [] as { title: string; items: readonly unknown[]; wheel?: boolean }[] }))
vi.mock('../../kit/picker-panel/picker-panel.js', async importActual => {
  const actual = await importActual<typeof import('../../kit/picker-panel/picker-panel.js')>()
  return {
    ...actual,
    openPickerPanel: (ask: Parameters<typeof actual.openPickerPanel>[0]) => {
      drawers.opened.push({ title: ask.title, items: ask.items, ...(ask.wheel ? { wheel: true } : {}) })
      return actual.openPickerPanel(ask)
    },
  }
})
// The seam reads the tiles under an aspect's tile through the hive; here
// there are none.
vi.mock('../../../../commands/trait-read.js', () => ({ childNamesAt: async () => [] as string[] }))
vi.mock('../../../../commands/decoration-kind-index.js', () => ({ titleForLabel: () => '' }))

const here = dirname(fileURLToPath(import.meta.url))
const ARTIFACTS = resolve(here, '..')
const BEE_KEY = '@revolucionstyle.com/SealDecorDrone'
/** The locales the shell ships: its catalogs are the one list. */
const LOCALES = readdirSync(resolve(here, '../../../../../../hypercomb-shared/i18n'))
  .filter(name => /^[a-z]{2}\.json$/.test(name)).map(name => name.slice(0, 2)).sort((a, b) => (a === 'en' ? -1 : b === 'en' ? 1 : a.localeCompare(b)))

/** The seals in the order the shelf has always held them. */
const SEALS: readonly SealSpec[] = [humidorSeal, flavourSeal, strengthSeal, wrapperSeal, vitolaSeal, burnSeal, drawSeal, pairingSeal]
const WORDS = ['humidor', 'flavour', 'strength', 'wrapper', 'vitola', 'burn', 'draw', 'pairing']
/** The seals that ship a starter list. */
const STARTED = ['strength', 'wrapper', 'vitola', 'burn', 'draw']

/** Every seal as it read before the carve (decor/aspect-decor.ts): its word,
 *  label, hint, the part its line opens with, whether it names the entry,
 *  and the answers it offers with no cigar kept, in English. The flavour
 *  seal's answers are the wheel's own, asked of the wheel each time. */
const BEFORE = [
  ['humidor', 'Cigar', 'Which cigar this was, from the ones you have kept.', 'Cigar', true, []],
  ['flavour', 'Flavour', 'What it tasted of.', 'Flavour', false, FLAVOR_CATEGORIES.flatMap(family => family.flavors.map(note => note.label))],
  ['strength', 'Strength', 'How strong it was.', 'Strength', false, ['Mild', 'Mild to medium', 'Medium', 'Medium to full', 'Full']],
  ['wrapper', 'Wrapper', 'The leaf it was wrapped in.', 'Wrapper', false,
    ['Claro', 'Connecticut', 'Natural', 'Colorado', 'Colorado maduro', 'Habano', 'Sumatra', 'Maduro', 'Oscuro']],
  ['vitola', 'Vitola', 'Its shape and size.', 'Vitola', false,
    ['Petit corona', 'Corona', 'Robusto', 'Toro', 'Gordo', 'Churchill', 'Lonsdale', 'Lancero', 'Panatela', 'Belicoso', 'Torpedo', 'Perfecto']],
  ['burn', 'Burn', 'How it burned.', 'Burn', false, ['Razor even', 'Even', 'A little wavy', 'Canoed', 'Needed relighting']],
  ['draw', 'Draw', 'How it drew.', 'Draw', false, ['Tight', 'Firm', 'Just right', 'Easy', 'Loose']],
  ['pairing', 'Pairing', 'What you had with it, in your own words.', 'Pairing', false, []],
] as const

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

/** A language service that speaks one locale of the seals' fragment. */
const speaking = (locale: string) => {
  const words = (FRAGMENT as Record<string, Record<string, string>>)[locale] ?? {}
  return { get: (key: string) => (key === I18N_IOC_KEY ? { t: (word: string) => words[word] ?? word } : undefined) }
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

afterEach(() => {
  Reflect.deleteProperty(window, 'ioc')
})

describe('the seals', () => {
  it('offers the vitolas the one size table has, in its order: the starter is data, and it never drifts from the form (W3-12 F16)', () => {
    expect(VITOLA_STARTER.values.map(value => value.id)).toEqual([...CIGAR_VITOLAS])
  })

  it('each states its role, its schema, its still and its keys, and conforms with the fixtures', () => {
    for (const spec of SEALS) {
      const seal = sealDecor(spec)
      expect(seal.role, spec.name).toBe('seal')
      expect(decorRole(seal), spec.name).toBe('seal')
      expect(seal.schema, spec.name).toEqual({})
      expect(seal.still, spec.name).toEqual({ at: 0 })
      expect([seal.labelKey, seal.hintKey, seal.aspect?.partKey], spec.name)
        .toEqual([`journal.seal.${spec.name}.label`, `journal.seal.${spec.name}.hint`, `journal.seal.${spec.name}.part`])
      expect(conformDecor(seal, sealFixtures), spec.name).toEqual([])
    }
  })

  it('each reads as it did before the carve, in English where no language is spoken', async () => {
    const now = await Promise.all(SEALS.map(async spec => {
      const seal = sealDecor(spec)
      const answers = (await seal.aspect?.choices()) ?? []
      return [seal.name, seal.label, seal.hint, seal.aspect?.part, !!seal.aspect?.names, answers.map(answer => answer.label)]
    }))
    expect(now).toEqual(BEFORE.map(row => [...row]))
  })

  it('offers each shipped answer by its id, the fold of the words it was offered as before', async () => {
    for (const spec of SEALS.filter(seal => STARTED.includes(seal.name))) {
      const answers = await spec.aspect.choices()
      expect(answers.length, spec.name).toBeGreaterThan(0)
      for (const answer of answers) {
        expect(answer.id, `${spec.name} ${answer.label}`).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
        expect(sealEnglish(choiceLabelKey(spec.name, answer.id as ValueId)), answer.id).toBe(answer.label)
      }
    }
    // Strength keeps the ids an entry already stores (journal-entry.ts `Strength`).
    expect((await strengthSeal.aspect.choices()).map(answer => answer.id)).toEqual(['mild', 'mild-medium', 'medium', 'medium-full', 'full'])
  })

  it('says its name, its hint and its answers in the hive\'s language', async () => {
    ;(window as unknown as { ioc: unknown }).ioc = speaking('ja')
    expect(sealWord(burnSeal.labelKey)).toBe('燃焼')
    expect(sealWord(flavourSeal.hintKey)).toBe('どんな味だったか。')
    expect((await burnSeal.aspect.choices()).map(answer => [answer.id, answer.label])).toEqual([
      ['razor-even', '完璧に均一'], ['even', '均一'], ['a-little-wavy', '少し波打った'], ['canoed', '片燃えした'], ['needed-relighting', '再着火が必要だった'],
    ])
    ;(window as unknown as { ioc: unknown }).ioc = speaking('de')
    expect((await strengthSeal.aspect.choices()).map(answer => answer.label)).toEqual(['Mild', 'Mild bis mittel', 'Mittel', 'Mittel bis kräftig', 'Kräftig'])
  })

  it('makes each seal from its own data file, named for its word', () => {
    expect(SEALS.map(spec => spec.name)).toEqual(WORDS)
    // The generator writes an index.ts beside them (scripts/prepare.ts); it
    // is not a seal.
    const files = readdirSync(join(here, 'seals'))
    expect(files.filter(name => name.endsWith('.ts') && name !== 'index.ts').sort()).toEqual(WORDS.map(word => `${word}.ts`).sort())
    // A seal that ships answers ships them as a starter list beside it.
    expect(files.filter(name => name.endsWith('-starter.json')).sort()).toEqual(STARTED.map(word => `${word}-starter.json`).sort())
  })

  it('is wax in the look\'s name red: no seal brings a colour, and no file here writes one', () => {
    for (const spec of SEALS) expect(Object.keys(spec).sort(), spec.name).toEqual(['aspect', 'device', 'hint', 'hintKey', 'label', 'labelKey', 'name'])
    const maker = readFileSync(join(here, 'seal-decor.ts'), 'utf8')
    expect(maker).toContain('look.nameRed')
    for (const path of sourcesHere().filter(path => !path.endsWith('.spec.ts'))) {
      const code = readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
      expect(code, path).not.toMatch(/['"`]#[0-9a-fA-F]{3,8}\b|\brgba?\(\s*\d|\bhsla?\(\s*\d/)
      expect(code, path).not.toMatch(/0x[0-9a-fA-F]{6}\b/)
    }
  })

  it('presses a device of its own into its face, the eight all unlike, each within the beads', () => {
    const shown = SEALS.map(spec => JSON.stringify(spec.device))
    expect(new Set(shown).size).toBe(SEALS.length)
    for (const spec of SEALS) {
      expect(spec.device.length, spec.name).toBeGreaterThan(0)
      for (const part of spec.device) {
        if ('dot' in part) {
          const [x, y, r] = part.dot
          expect(Math.hypot(x - 50, y - 50) + r, `${spec.name} dot`).toBeLessThanOrEqual(DEVICE_REACH)
          continue
        }
        // Absolute M, L, C, Q and Z steps only, each point a pair.
        expect(part.path, spec.name).toMatch(/^\s*M[\d\s.MLCQZ-]*$/)
        for (const step of part.path.matchAll(/([MLCQZ])([^MLCQZ]*)/g)) {
          const numbers = step[2]!.trim() ? step[2]!.trim().split(/[\s,]+/).map(Number) : []
          expect(numbers.length % 2, `${spec.name} ${step[0]}`).toBe(0)
          expect(numbers.every(Number.isFinite), `${spec.name} ${step[0]}`).toBe(true)
          for (let i = 0; i < numbers.length; i += 2) {
            const reach = Math.hypot(numbers[i]! - 50, numbers[i + 1]! - 50) + (part.line ?? 0) / 2
            expect(reach, `${spec.name} ${step[0]}`).toBeLessThanOrEqual(DEVICE_REACH)
          }
        }
      }
    }
  })

  it('draws the same eight unlike faces in every language, and never a letter', () => {
    /** A 2D context that keeps what is drawn on it, and Path2D as its words. */
    class Path { constructor(readonly d: string) {} }
    const drawn = (): string[] => {
      const out: string[] = []
      const ctx = new Proxy({} as Record<string, unknown>, {
        get: (_, key: string) => (key === 'createRadialGradient' ? () => ({ addColorStop: () => undefined }) : (...args: unknown[]) => {
          if (['fill', 'stroke', 'arc', 'fillText', 'strokeText'].includes(key)) {
            out.push(`${key}(${args.map(arg => (arg instanceof Path ? arg.d : typeof arg === 'number' ? arg.toFixed(2) : String(arg))).join(',')})`)
          }
        }),
        set: () => true,
      })
      return Object.assign(out, { ctx })
    }
    // What the face is made of is the device, never the seal's name.
    const maker = readFileSync(join(here, 'seal-decor.ts'), 'utf8')
    expect(maker).not.toMatch(/fillText|strokeText|sealWord\(/)
    vi.stubGlobal('Path2D', Path)
    try {
      let english: string[] | null = null
      for (const locale of LOCALES) {
        ;(window as unknown as { ioc: unknown }).ioc = speaking(locale)
        const faces = SEALS.map(spec => {
          const out = drawn()
          paintFace((out as unknown as { ctx: Parameters<typeof paintFace>[0] }).ctx, 128, spec.device, LOOK, 1)
          expect(out.filter(call => /Text\(/.test(call)), `${locale} ${spec.name}`).toEqual([])
          return out.join(';')
        })
        // Pairwise unlike, in this language.
        expect(new Set(faces).size, locale).toBe(SEALS.length)
        // And what is drawn does not depend on the language at all.
        if (english) expect(faces, locale).toEqual(english)
        else english = faces
      }
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

// ── stand-ins for making a seal without a renderer ────────────────────

/** A 2D context that keeps every word painted on it (with its font and
 *  where), measures a letter as six tenths of its size, and answers every
 *  other call with something that takes colour stops. */
function brush(canvas: HTMLCanvasElement, words: { text: string; font: string; y: number }[]): unknown {
  const size = (font: unknown): number => Number(/(\d+(?:\.\d+)?)px/.exec(String(font))?.[1] ?? 10)
  const kept: Record<string, unknown> = { canvas, font: '10px sans-serif' }
  return new Proxy(kept, {
    get: (target, key: string) => key in target ? target[key]
      : key === 'measureText' ? (text: string) => ({ width: [...text].length * size(target['font']) * 0.6 })
      : key === 'fillText' ? (text: string, _x: number, y: number) => { words.push({ text, font: String(target['font']), y }) }
      : () => ({ addColorStop() {} }),
    set: (target, key: string, value) => { target[key] = value; return true },
  })
}

class Point3 {
  x = 0; y = 0; z = 0
  set(x: number, y: number, z: number): this { this.x = x; this.y = y; this.z = z; return this }
}
/** A node: scaled, then turned about x, y and z, then offset, as the
 *  stage's frames stand what they hold. */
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
  addChild(child: Node3D): Node3D { return this.addChildAt(child, this.children.length) }
  addChildAt(child: Node3D, at: number): Node3D {
    child.removeFromParent()
    child.parent = this
    this.children.splice(at, 0, child)
    return child
  }
  removeFromParent(): void {
    if (!this.parent) return
    this.parent.children.splice(this.parent.children.indexOf(this), 1)
    this.parent = null
  }
  toGlobal(point: { x: number; y: number; z: number }, out = new Point3()): Point3 {
    let { x, y, z } = point
    for (let at: Node3D | null = this; at; at = at.parent) {
      x *= at.scale.x; y *= at.scale.y; z *= at.scale.z
      let c = Math.cos(at.rotation.x), s = Math.sin(at.rotation.x)
      ;[y, z] = [y * c - z * s, y * s + z * c]
      c = Math.cos(at.rotation.y); s = Math.sin(at.rotation.y)
      ;[x, z] = [x * c + z * s, z * c - x * s]
      c = Math.cos(at.rotation.z); s = Math.sin(at.rotation.z)
      ;[x, y] = [x * c - y * s, x * s + y * c]
      x += at.position.x; y += at.position.y; z += at.position.z
    }
    return out.set(x, y, z)
  }
  toLocal(point: { x: number; y: number; z: number }, from?: Node3D, out = new Point3()): Point3 {
    const world = from ? from.toGlobal(point) : point
    let { x, y, z } = world
    const chain: Node3D[] = []
    for (let at: Node3D | null = this; at; at = at.parent) chain.unshift(at)
    for (const at of chain) {
      x -= at.position.x; y -= at.position.y; z -= at.position.z
      let c = Math.cos(-at.rotation.z), s = Math.sin(-at.rotation.z)
      ;[x, y] = [x * c - y * s, x * s + y * c]
      c = Math.cos(-at.rotation.y); s = Math.sin(-at.rotation.y)
      ;[x, z] = [x * c + z * s, z * c - x * s]
      c = Math.cos(-at.rotation.x); s = Math.sin(-at.rotation.x)
      ;[y, z] = [y * c - z * s, y * s + z * c]
      x /= at.scale.x; y /= at.scale.y; z /= at.scale.z
    }
    return out.set(x, y, z)
  }
  destroy(options?: { children?: boolean }): void {
    this.destroyed++
    if (options?.children) for (const child of [...this.children]) child.destroy(options)
  }
}
class Geometry3D {
  destroyed = 0
  constructor(readonly arrays: unknown) {}
  destroy(): void { this.destroyed++ }
}
class Made {
  destroyed = 0
  alpha = 1
  constructor(readonly options: Record<string, unknown> = {}) {
    if (typeof options['alpha'] === 'number') this.alpha = options['alpha'] as number
  }
  destroy(): void { this.destroyed++ }
}
class Material3D extends Made {}
class PhongMaterial extends Made {}
class FlatMaterial extends Made {}
class PlaneGeometry extends Geometry3D {
  constructor(readonly options: { width: number; height: number }) { super(options) }
}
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
  constructor(readonly options: { source: unknown }) {}
  destroy(): void { this.destroyed++ }
}
class CanvasSource { constructor(readonly options: Record<string, unknown>) {} }
class BufferImageSource { constructor(readonly options: Record<string, unknown>) {} }

/** The libraries as far as a seal asks of them. */
const LENT = {
  pixi: { Texture, CanvasSource, BufferImageSource },
  p3d: { Container3D: Node3D, Mesh3D, Geometry3D, PlaneGeometry, Material3D, PhongMaterial, FlatMaterial, Vector3: Point3 },
}

/** The scene handle as far as a seal asks: where it stands, how large it is
 *  drawn, where the header is, its words, and being told of a change. */
function sealScene(over: Record<string, unknown> = {}) {
  const listeners = new Set<() => void>()
  const fields: Record<string, unknown> = {
    version: 4, word: 'strength', anchor: 'shelf', level: 0, tier: 'low', calm: false, look: LOOK,
    words: (FRAGMENT as Record<string, Record<string, string>>)['en'], ...over,
  }
  const scene = {
    get version() { return fields['version'] },
    get word() { return fields['word'] },
    get anchor() { return fields['anchor'] },
    get level() { return fields['level'] },
    get tier() { return fields['tier'] },
    get calm() { return fields['calm'] },
    get look() { return fields['look'] },
    get headerSpan() { return fields['headerSpan'] },
    get pixelsPerUnit() { return fields['pixelsPerUnit'] },
    t: (key: string) => (fields['words'] as Record<string, string> | undefined)?.[key] ?? key,
    watch: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
  } as unknown as DecorScene
  return { scene, fields, listeners }
}

describe('the tag a seal wears', () => {
  /** Every word painted on a canvas, with the font it was painted in and
   *  where, in the canvas's pixels. */
  let words: { text: string; font: string; y: number }[] = []
  const px = (font: unknown): number => Number(/(\d+(?:\.\d+)?)px/.exec(String(font))?.[1] ?? 10)
  beforeEach(() => {
    words = []
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement, kind: string) {
      return kind === '2d' ? brush(this, words) as never : null
    } as never)
  })
  afterEach(() => { vi.restoreAllMocks() })

  it('paints its word in the look\'s label type at its one size, on a slip a little wider than the word', () => {
    const tag = paintSealTag('Draw', LOOK, { px: 96 })!
    expect(words.map(word => word.text)).toEqual(['Draw'])
    expect(words[0]!.font).toContain('600')
    expect(words[0]!.font).toContain(TYPE_FAMILY.sans)
    expect(tag.font).toBe(SEAL_TAG.font)
    expect(px(words[0]!.font)).toBeCloseTo(SEAL_TAG.font * 96, 0)
    expect(tag.slip).toBeLessThanOrEqual(SEAL_TAG.most)
    expect(tag.slip).toBeGreaterThanOrEqual(4 * SEAL_TAG.font * 0.6 + 2 * SEAL_TAG.pad - 1e-9)
  })

  it('never sets a word smaller: one too long for its slip is set on two lines, broken where a syllable opens', () => {
    const tag = paintSealTag('Harmonização', LOOK, { px: 96 })!
    expect(tag.lines).toEqual(['Harmo-', 'nização'])
    expect(words.map(word => word.text)).toEqual(['Harmo-', 'nização'])
    for (const word of words) expect(px(word.font)).toBeCloseTo(SEAL_TAG.font * 96, 0)
    expect(tag.font).toBe(SEAL_TAG.font)
    expect(tag.slip).toBeLessThanOrEqual(SEAL_TAG.most)
    // Two words are set on two lines at their space, never broken inside.
    expect(paintSealTag('Daun pembungkus', LOOK, { px: 96 })!.lines).toEqual(['Daun', 'pembungkus'])
  })

  it('where it is known how large it is drawn, a word that will not fit is set smaller before the slip widens, never under the floor (W3-12 F19)', () => {
    // No syllable opens in it: it cannot be broken.
    const tag = paintSealTag('Brrrrrrrrrr', LOOK, { px: 48, drawn: 30 })!
    expect(tag.font).toBeLessThan(SEAL_TAG.font)
    expect(tag.font * 30).toBeGreaterThanOrEqual(SEAL_TAG_FLOOR_PX - 1e-9)
    expect(tag.slip).toBeLessThanOrEqual(SEAL_TAG.most + 1e-9)
    for (const word of words) expect(px(word.font)).toBeCloseTo(tag.font * 48, 0)
    // Too long even so: set at the floor, and only then a little wider.
    const longer = paintSealTag('Brrrrrrrrrrrrrr', LOOK, { px: 48, drawn: 30 })!
    expect(longer.font * 30).toBeCloseTo(SEAL_TAG_FLOOR_PX, 6)
    expect(longer.slip).toBeGreaterThan(SEAL_TAG.most)
    // Not known how large: its one size, as always.
    expect(paintSealTag('Brrrrrrrrrr', LOOK, { px: 48 })!.font).toBe(SEAL_TAG.font)
  })

  it('breaks a word only before the consonants a syllable opens with, and a word of one syllable never', () => {
    const broken = (word: string): string[] => sealTagBreaks(word).map(at => `${[...word].slice(0, at).join('')}-${[...word].slice(at).join('')}`)
    expect(broken('Combustión')).toEqual(['Com-bustión', 'Combus-tión'])
    expect(broken('Harmonização')).toContain('Harmo-nização')
    expect(broken('Begleitung')).toEqual(['Be-gleitung', 'Beglei-tung'])
    expect(broken('Deckblatt')).toEqual(['Deck-blatt'])
    expect(broken('Крепость')).toEqual(['Кре-пость'])
    expect(broken('Strength')).toEqual([])
    expect(broken('Zug')).toEqual([])
  })

  it('paints every seal\'s name in every language the shell ships at its one size, on two lines at the most, never cut', () => {
    for (const locale of LOCALES) {
      const said = (FRAGMENT as Record<string, Record<string, string>>)[locale]!
      for (const spec of SEALS) {
        words = []
        const name = sealTagWord(said[spec.labelKey] ?? '', spec.labelKey, spec.label)
        const tag = paintSealTag(name, LOOK, { px: 48, lie: 'tucked' })!
        expect(tag, `${locale} ${spec.name}`).not.toBeNull()
        expect(tag.lines.length, `${locale} ${spec.name}`).toBeLessThanOrEqual(2)
        for (const word of words) expect(px(word.font), `${locale} ${spec.name}`).toBeCloseTo(SEAL_TAG.font * 48, 1)
        // Every letter is painted: the lines read back as the name (a word
        // broken where a syllable opens, the words round it kept whole).
        const back = tag.lines.length === 2 && tag.lines[0]!.endsWith('-')
          ? tag.lines[0]!.slice(0, -1) + tag.lines[1]
          : tag.lines.join(' ')
        expect(back, `${locale} ${spec.name}`).toBe(name.trim())
        // Never wider than the box lays its seals apart: no slip runs under
        // the next compartment's wall (W3-12 F19, ru "Покровный лист").
        expect(tag.slip, `${locale} ${spec.name}: ${tag.lines.join(' / ')}`).toBeLessThanOrEqual(SEAL_TAG.most + 1e-9)
      }
    }
    // Where the desk draws a seal at full size (some 19.5 px to its unit at
    // 1440 wide, Milestone 1's measure), the word is the look's smallest
    // text or larger: the size no word is ever set below.
    expect(SEAL_TAG_FLOOR_PX).toBe(13)
    expect(SEAL_TAG.font * 19.5).toBeGreaterThanOrEqual(SEAL_TAG_FLOOR_PX)
  })

  it('is not painted, word or slip, where its word would be drawn under the look\'s smallest text', () => {
    expect(paintSealTag('Draw', LOOK, { px: 96, drawn: 18 })).toBeNull()
    expect(words).toEqual([])
    expect(paintSealTag('Draw', LOOK, { px: 96, drawn: 20 })).not.toBeNull()
    expect(paintSealTag('  ', LOOK, { px: 96 })).toBeNull()
  })

  it('is tucked under the seal\'s lower edge, and its word is set below the wax', () => {
    const tag = paintSealTag('Burn', LOOK, { px: 96 })!
    // Its top under the wax (a seal is 2.2 across); its slip's middle below.
    expect(SEAL_TAG.top).toBeGreaterThan(-1.1)
    expect(SEAL_TAG.top).toBeLessThan(-0.5)
    const middle = tagMiddle('tucked', tag.slip, tag.tall)
    expect(middle.y + tag.tall / 2).toBeCloseTo(SEAL_TAG.top, 9)
    expect(Math.abs(middle.x)).toBeLessThan(1e-9)
    // The word's capitals (three quarters of its size above its middle)
    // below the wax at its lowest, however far down its tag lies.
    const wordMiddle = SEAL_TAG.top - (words[0]!.y / 96 - SEAL_TAG_SHADOW.near)
    expect(wordMiddle + SEAL_TAG.font * 0.375).toBeLessThan(-SEAL_TAG.wax)
    expect(SEAL_TAG_ONE_LINE).toBeCloseTo(tag.tall, 9)
  })

  it('lies beside a seal set out, its near end under the wax, its word clear of it', () => {
    const left = paintSealTag('Strength', LOOK, { px: 96, lie: 'left' })!
    const middle = tagMiddle('left', left.slip, left.tall)
    // Its near end runs under the wax's edge, and no further.
    expect(middle.x + left.slip / 2).toBeCloseTo(-(SEAL_TAG.rim - SEAL_TAG.tuck), 9)
    expect(middle.x + left.slip / 2).toBeGreaterThan(-SEAL_TAG.rim)
    const right = tagMiddle('right', left.slip, left.tall)
    expect(right.x).toBeCloseTo(-middle.x, 9)
  })

  it('carries the seal\'s name in the participant\'s language, and its own English where nobody has the word', () => {
    const key = 'journal.seal.strength.label'
    expect(sealTagWord('Fuerza', key, 'Strength')).toBe('Fuerza')
    expect(sealTagWord(key, key, 'Strength')).toBe('Strength')
    expect(sealTagWord('', key, 'Strength')).toBe('Strength')
    // Every seal's English is a word, never its key.
    for (const spec of SEALS) expect(sealTagWord(spec.labelKey, spec.labelKey, spec.label), spec.name).not.toMatch(/^journal\./)
  })

  it('is not painted where there is nothing to paint with', () => {
    vi.restoreAllMocks()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => null) as never)
    expect(paintSealTag('Draw', LOOK, { px: 96 })).toBeNull()
  })

  it('paints no word of its own: its tag is the kit\'s paper tag, painted by the kit\'s painter (W3-R03)', () => {
    const painters = readdirSync(here).filter(name => name.endsWith('.ts') && !name.endsWith('.spec.ts'))
      .filter(name => /fillText|strokeText/.test(readFileSync(join(here, name), 'utf8')))
    expect(painters).toEqual([])
    expect(readFileSync(join(here, 'seal-tag.ts'), 'utf8')).toMatch(/\bpaintTag\(/)
  })

  it('lies turned as it fell in the box, and turned eight to twelve degrees when it is laid out by hand', () => {
    expect(SEAL_FELL).toBeGreaterThan(0)
    expect(SEAL_FELL).toBeLessThanOrEqual(0.35)
    expect(SEAL_LAID.least).toBeCloseTo((8 * Math.PI) / 180, 2)
    expect(SEAL_LAID.most).toBeCloseTo((12 * Math.PI) / 180, 2)
  })
})

describe('a seal, made, and its tag', () => {
  let words: { text: string; font: string; y: number }[] = []
  beforeEach(() => {
    words = []
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement, kind: string) {
      return kind === '2d' ? brush(this, words) as never : null
    } as never)
  })
  afterEach(() => { vi.restoreAllMocks() })

  /** A room as the stage holds one: a root, and in it a frame for each
   *  thing (scaled to the world's units, pitched back as a seal rests),
   *  the seal in the first. */
  function room(others: readonly { x: number; y: number }[] = [], unit = 1.7) {
    const root = new Node3D()
    const frame = new Node3D({ parent: root })
    frame.position.set(-20, -30, 0)
    frame.scale.set(unit, unit, unit)
    frame.rotation.x = 0.1
    const turn = new Node3D({ parent: frame })
    for (const other of others) {
      const near = new Node3D({ parent: root })
      near.position.set(frame.position.x + other.x * unit, frame.position.y + other.y * unit, 0)
      near.scale.set(unit, unit, unit)
      new Node3D({ parent: near })
    }
    return { root, turn }
  }

  function made(spec: SealSpec, over: Record<string, unknown> = {}, others?: readonly { x: number; y: number }[]) {
    const { scene, fields, listeners } = sealScene(over)
    const seal = makeSeal(spec, { ...LENT, scene } as unknown as DecorContext)
    const { root, turn } = room(others)
    turn.addChild(seal.node as unknown as Node3D)
    const tag = (seal.node as unknown as Node3D).children.find(child => child.label === 'journal:seal:tag')!
    const body = (seal.node as unknown as Node3D).children.find(child => child.label === 'journal:seal:body')!
    let time = 0
    const step = (seconds = 0.3): void => { time += seconds; seal.update(seconds, time) }
    return { seal, scene, fields, listeners, tag, body, root, step }
  }

  it('wears its tag at rest in the box where its word is drawn at the look\'s smallest text or larger, and none where smaller', () => {
    const large = made(strengthSeal, { anchor: 'shelf', pixelsPerUnit: 20 })
    large.step()
    expect(large.tag.visible).toBe(true)
    expect(words.map(word => word.text)).toEqual(['Strength'])
    words = []
    const small = made(strengthSeal, { anchor: 'shelf', pixelsPerUnit: 15 })
    small.step()
    expect(small.tag.visible).toBe(false)
    expect(words).toEqual([])
    // Drawn larger later (the page grew), it shows it then.
    small.fields['pixelsPerUnit'] = 22
    small.step()
    expect(small.tag.visible).toBe(true)
  })

  it('wears none while it is carried, and its tag again once it is set down', () => {
    const one = made(drawSeal, { anchor: 'shelf', pixelsPerUnit: 20 })
    one.step()
    expect(one.tag.visible).toBe(true)
    one.seal.carried(true)
    one.step()
    expect(one.tag.visible).toBe(false)
    one.seal.carried(false)
    one.step()
    expect(one.tag.visible).toBe(true)
  })

  it('wears none at rest in a box fitted too close for tags, and unfolds it on a hover, at the smallest text, in front of what lies near', () => {
    // Row-mates closer than two tags and their air: a fitted box.
    const close = made(burnSeal, { anchor: 'shelf', pixelsPerUnit: 16, calm: true }, [{ x: -3.3, y: 0 }, { x: 3.3, y: 0 }])
    close.step()
    expect(close.tag.visible).toBe(false)
    close.seal.hovered(true)
    close.step()
    expect(close.tag.visible).toBe(true)
    expect(close.tag.position.z).toBeGreaterThan(0)
    expect(close.tag.scale.x * SEAL_TAG.font * 16).toBeGreaterThanOrEqual(SEAL_TAG_FLOOR_PX - 1e-9)
    close.seal.hovered(false)
    close.step()
    expect(close.tag.visible).toBe(false)
    // Far enough apart for two of the widest tags and air, it wears its own.
    const apart = made(burnSeal, { anchor: 'shelf', pixelsPerUnit: 20 }, [{ x: -3.75, y: 0 }, { x: 3.75, y: 0 }])
    apart.step()
    expect(apart.tag.visible).toBe(true)
    expect(apart.tag.position.z).toBeLessThan(0)
  })

  it('keeps a tag\'s height of air between its tag and the next row, or wears none', () => {
    const reach = SEAL_TAG.top - SEAL_TAG.drop - SEAL_TAG_ONE_LINE - SEAL_TAG_ONE_LINE - 1.1
    const tight = made(burnSeal, { anchor: 'shelf', pixelsPerUnit: 20 }, [{ x: 1.9, y: reach + 0.3 }])
    tight.step()
    expect(tight.tag.visible).toBe(false)
    const clear = made(burnSeal, { anchor: 'shelf', pixelsPerUnit: 20 }, [{ x: 1.9, y: reach - 0.5 }])
    clear.step()
    expect(clear.tag.visible).toBe(true)
  })

  it('set out, wears its tag beside it on the side away from the header\'s middle', () => {
    const left = made(vitolaSeal, { anchor: 'seal', pixelsPerUnit: 20, headerSpan: { x: 0, y: 30, width: 40, height: 8 } })
    left.step()
    expect(left.tag.visible).toBe(true)
    const leftMesh = left.tag.children[0]!
    expect(leftMesh.position.x).toBeLessThan(-SEAL_TAG.rim + SEAL_TAG.tuck)
    const right = made(vitolaSeal, { anchor: 'seal', pixelsPerUnit: 20, headerSpan: { x: -80, y: 30, width: 40, height: 8 } })
    right.step()
    expect(right.tag.children[0]!.position.x).toBeGreaterThan(SEAL_TAG.rim - SEAL_TAG.tuck)
    // Not where its word would be smaller than the smallest text.
    const small = made(vitolaSeal, { anchor: 'seal', pixelsPerUnit: 12 })
    small.step()
    expect(small.tag.visible).toBe(false)
  })

  it('lies turned as it fell: in the box by its word, set out eight to twelve degrees, never square', () => {
    for (const spec of SEALS) {
      const boxed = made(spec, { anchor: 'shelf', pixelsPerUnit: 20 })
      boxed.step()
      expect(Math.abs(boxed.body.rotation.z), spec.name).toBeGreaterThan(0)
      expect(Math.abs(boxed.body.rotation.z), spec.name).toBeLessThanOrEqual(SEAL_FELL)
      const laid = made(spec, { anchor: 'seal', pixelsPerUnit: 20 })
      laid.step()
      expect(Math.abs(laid.body.rotation.z), spec.name).toBeGreaterThanOrEqual(SEAL_LAID.least - 1e-9)
      expect(Math.abs(laid.body.rotation.z), spec.name).toBeLessThanOrEqual(SEAL_LAID.most + 1e-9)
    }
  })

  it('says its tag again in the participant\'s new language', () => {
    const one = made(strengthSeal, { anchor: 'shelf', pixelsPerUnit: 20 })
    one.step()
    one.fields['words'] = (FRAGMENT as Record<string, Record<string, string>>)['es']
    for (const listener of one.listeners) listener()
    one.step()
    expect(words.map(word => word.text)).toEqual(['Strength', 'Fuerza'])
  })

  it('lets go of its tag\'s picture, shape and material once, and stops listening, when it is let go', () => {
    const one = made(strengthSeal, { anchor: 'shelf', pixelsPerUnit: 20 })
    one.step()
    const mesh = one.tag.children[0] as Mesh3D
    const texture = mesh.material.options['baseColorTexture'] as Texture
    expect(one.listeners.size).toBe(1)
    one.seal.dispose()
    one.seal.dispose()
    expect(mesh.geometry.destroyed).toBe(1)
    expect(mesh.material.destroyed).toBe(1)
    expect(texture.destroyed).toBe(1)
    expect(one.listeners.size).toBe(0)
    // Stepped after, it does nothing.
    one.step()
  })
})

describe('the seals\' words', () => {
  it('are a sound fragment in every locale the shell ships', () => {
    expect(LOCALES).toHaveLength(14)
    expect(fragmentProblems(FRAGMENT, LOCALES)).toEqual([])
  })

  it('carry every key a seal states and every answer it ships, and nothing else', async () => {
    const stated = new Set<string>()
    for (const spec of SEALS) {
      for (const key of [spec.labelKey, spec.hintKey, spec.aspect.partKey!]) stated.add(key)
      if (!STARTED.includes(spec.name)) continue
      for (const answer of await spec.aspect.choices()) {
        stated.add(choiceLabelKey(spec.name, answer.id as ValueId))
        // An answer that is tuned names each of its stops too (D-56).
        for (const stop of tuningOf(spec.name, answer.id ?? '')?.stops ?? []) stated.add(choiceLabelKey(spec.name, stop as ValueId))
      }
    }
    expect([...stated].sort()).toEqual([...SEAL_WORD_KEYS].sort())
  })
})

describe('how a seal shows what is done with it', () => {
  it('lies still at rest: nothing sways or loops', () => {
    const rest = { from: SEAL_POSES.rest, to: SEAL_POSES.rest, start: 0, span: 0 }
    expect(poseAt(rest, 0)).toEqual(poseAt(rest, 37.5))
    expect(SEAL_POSES.rest).toEqual({ lift: 0, tip: 0, grow: 1, shadow: 0 })
  })

  it('shows a hover within the state time, and a carry within the settle time, its shadow lengthening', () => {
    const span = handSpan('rest', 'hover', false)
    expect(span * 1000).toBeLessThanOrEqual(MOTION.state)
    const hover = { from: SEAL_POSES.rest, to: SEAL_POSES.hover, start: 1, span }
    expect(poseAt(hover, 1 + span)).toEqual(SEAL_POSES.hover)
    expect(poseAt(hover, 1 + span / 2).lift).toBeGreaterThan(0)
    expect(SEAL_POSES.hover.shadow).toBeGreaterThan(SEAL_POSES.rest.shadow)
    expect(SEAL_POSES.carried.lift).toBeGreaterThan(SEAL_POSES.hover.lift)
    expect(handSpan('hover', 'carried', false) * 1000).toBe(MOTION.settle)
  })

  it('does not grow when carried, since the stage already holds what it carries larger, and hovers with a lighter shadow than it is carried with', () => {
    expect(SEAL_POSES.carried.grow).toBe(1)
    expect(SEAL_POSES.hover.shadow).toBeLessThan(SEAL_POSES.carried.shadow)
    expect(SEAL_POSES.hover.shadow).toBeLessThanOrEqual(0.5)
  })

  it('sinks under a press within the state time and comes back', () => {
    expect(pressAt(MOTION.state / 1000, false)).toBeCloseTo(1, 5)
    expect(pressAt((MOTION.state + MOTION.settle) / 1000, false)).toBeCloseTo(0, 6)
    expect(pressAt(1, false)).toBe(0)
    expect(pressAt(0.05, false)).toBeGreaterThan(0)
  })

  it('shows every change at once, and no press, when less motion is asked for', () => {
    expect(handSpan('rest', 'hover', true)).toBe(0)
    expect(handSpan('hover', 'carried', true)).toBe(0)
    expect(pressAt(0.05, true)).toBe(0)
  })
})

describe('pressed or set down, a seal\'s answers open through the choices seam', () => {
  let host: HTMLElement
  let offs: (() => void)[] = []
  const seam = async () => (await import('../../scene/seams/choices.js')).sceneChoices

  beforeEach(() => {
    drawers.opened.length = 0
    offs = []
    host = document.createElement('div')
    document.body.appendChild(host)
  })

  afterEach(() => {
    for (const off of offs) off()
    host.remove()
  })

  /** Press a seal as the scene does (journal-scene.drone.ts `#setDown`,
   *  `#decide`): its answers, then the seam's offer. */
  const press = async (spec: SealSpec, chose: (choice: DecorChoice) => void = () => undefined) => {
    const s = await seam()
    const artifact = sealDecor(spec)
    const choices = await s.answers(spec.name, artifact.aspect!, () => ['cigar-journal', spec.name])
    const up = s.offer({ host, artifact, choices, beside: undefined, at: { x: 40, y: 40, width: 30 }, chose, away: () => undefined })
    return { choices, up }
  }

  it('deals a seal\'s own answers in the drawer, by their ids', async () => {
    const { choices, up } = await press(burnSeal)
    expect(choices).toEqual(starterAnswers(JSON.parse(readFileSync(join(here, 'seals', 'burn-starter.json'), 'utf8'))))
    expect(drawers.opened).toHaveLength(1)
    expect(drawers.opened[0]!.items).toEqual(choices)
    expect(host.querySelector('.hc-journal-picker')).not.toBeNull()
    up.close()
  })

  describe('the flavour seal', () => {
    let opened: unknown[] = []
    let closed = 0
    /** The wheel as the hive has it (wheel/flavor-wheel.drone.ts): listening
     *  for `wheel:open` and `wheel:close`. */
    const wheelUp = (): void => {
      offs.push(
        EffectBus.on('wheel:open', payload => { opened.push(payload) }),
        EffectBus.on('wheel:close', () => { closed++ }),
      )
    }
    beforeEach(() => { opened = []; closed = 0 })

    // DECLARED DEBT (seals/flavour.ts): until the scene hands the wheel's
    // word to the seam before it opens a bare line for an aspect with no
    // answers (journal-scene.drone.ts #setDown), the seal answers with the
    // wheel's own index, read live. When that lands, flavour.ts becomes
    // noAnswers and this asserts (await flavourSeal.aspect.choices()) is [].
    it('answers to the wheel\'s word, with the wheel\'s own index read live (declared debt), and writes no flavour of its own', async () => {
      expect(flavourSeal.name).toBe(FLAVOUR_WORD)
      const answers = await flavourSeal.aspect.choices()
      expect(answers.map(answer => answer.id)).toEqual(FLAVOUR_STARTER.values.map(value => value.id))
      expect(answers.every(answer => !!answer.group)).toBe(true)
      const source = readFileSync(join(here, 'seals', 'flavour.ts'), 'utf8')
      const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
      // Its one source is the wheel's index: no list file of its own, no
      // other flavour data, and no flavour written in it.
      expect(named(code).filter(spec => /flavor-data|flavour-starter|\.json$/.test(spec))).toEqual(['../../../../wheel/flavor-data.js'])
      expect(code).not.toMatch(/FLAVOR_CATEGORIES|FLAVOUR_STARTER/)
      expect(code).toMatch(/choices:\s*flavourAnswers\b/)
      for (const value of FLAVOUR_STARTER.values) expect(code, value.id).not.toContain(`'${value.id}'`)
      // No label or id of the wheel's is anywhere in the seals' words.
      const english = JSON.stringify((FRAGMENT as Record<string, unknown>)['en'])
      for (const value of FLAVOUR_STARTER.values) expect(english).not.toContain(`flavour.${value.id}"`)
    })

    it('opens the existing flavour wheel, writes what the wheel selects, and never opens the picker panel', async () => {
      wheelUp()
      // A selection an earlier opening left on the bus is not this one's.
      EffectBus.emit('wheel:selection-changed', { selected: ['oak'] })
      const written: DecorChoice[] = []
      const { choices, up } = await press(flavourSeal, choice => { written.push(choice) })
      expect(choices.length).toBeGreaterThan(0)
      expect(opened).toEqual([{ profile: { selected: [] } }])
      expect(drawers.opened).toEqual([])
      expect(host.querySelector('.hc-journal-picker')).toBeNull()
      EffectBus.emit('wheel:selection-changed', { selected: ['cedar', 'black-pepper'] })
      expect(written.map(choice => choice.id)).toEqual(['cedar', 'black-pepper'])
      expect(written.every(choice => choice.group)).toBe(true)
      up.close()
      expect(closed).toBe(1)
      expect(drawers.opened).toEqual([])
    })

    it('is never dealt in the drawer by another way in: set down again, with what the page says', async () => {
      wheelUp()
      const s = await seam()
      const artifact = sealDecor(flavourSeal)
      for (const at of [null, { x: 200, y: 300 }]) {
        const up = s.offer({ host, artifact, choices: await flavourSeal.aspect.choices(), chosen: ['cocoa', 'cedar'], beside: undefined, at, chose: () => undefined, away: () => undefined })
        up.close()
      }
      expect(opened).toEqual([{ profile: { selected: ['cocoa', 'cedar'] } }, { profile: { selected: ['cocoa', 'cedar'] } }])
      expect(drawers.opened).toEqual([])
    })

    it('with no wheel listening, deals none of the wheel\'s flavours: the participant\'s own words only', async () => {
      const { up } = await press(flavourSeal)
      expect(opened).toEqual([])
      expect(drawers.opened.map(drawer => drawer.wheel)).toEqual([true])
      expect(host.querySelectorAll('.hc-journal-picker [role="option"]')).toHaveLength(0)
      up.close()
    })
  })
})

describe('the seals\' bee', () => {
  let ioc: ReturnType<typeof standInIoc>

  beforeEach(() => {
    ioc = standInIoc()
    ;(window as unknown as { ioc: unknown }).ioc = ioc
    vi.resetModules()
  })

  it('offers the eight words as seals, in their order, and brings each only when the registry is asked to', async () => {
    await import('./seal.drone.js')
    // The registry's own bee may load after this one.
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)

    expect(registry.names()).toEqual(WORDS)
    for (const word of WORDS) {
      expect(registry.roleOf(word), word).toBe('seal')
      expect(registry.named(word), word).toBeUndefined()
    }

    const brought = await registry.load(WORDS)
    expect(brought.map(seal => seal.name)).toEqual(WORDS)
    expect(brought.map(seal => [seal.label, seal.hint, seal.aspect?.part])).toEqual(SEALS.map(spec => [spec.label, spec.hint, spec.aspect.part]))
    for (const seal of brought) expect(registry.named(seal.name)).toBe(seal)
  })

  it('stands aside for a dedicated artifact of the same word, as a seal does', async () => {
    await import('./seal.drone.js')
    const registry = new DecorRegistry()
    ioc.register(DECOR_REGISTRY_KEY, registry)
    const wheel = { name: 'flavour', label: 'a flavour wheel', role: 'tool' as const, make: () => { throw new Error('not made here') } }
    registry.add(wheel)
    await registry.load(['flavour'])
    expect(registry.named('flavour')).toBe(wheel)
  })

  it('registers itself, and does nothing when pulsed', async () => {
    const bee = await import('./seal.drone.js')
    const drone = ioc.get(BEE_KEY) as { pulse(grammar: string): Promise<void>; iocKey: string }
    expect(drone).toBeInstanceOf(bee.SealDecorDrone)
    expect(drone.iocKey).toBe(BEE_KEY)
    const before = [...ioc.services.keys()]
    await drone.pulse('')
    expect([...ioc.services.keys()]).toEqual(before)
  })
})

describe('the seals\' directory', () => {
  it('has the parts every artifact has', () => {
    const names = readdirSync(here)
    for (const part of ['seal.drone.ts', 'seal-decor.ts', 'seal.fixtures.ts', 'seal.spec.ts', 'seals', 'words']) expect(names).toContain(part)
    expect(readdirSync(join(here, 'words'))).toContain('words.json')
  })

  it('registers from its bee only, and the bee brings a seal\'s code only when it is wanted', () => {
    const bee = readFileSync(join(here, 'seal.drone.ts'), 'utf8')
    const atLoad = loadedAtLoad(bee)
    expect(atLoad.filter(spec => spec.startsWith('.') && resolve(here, spec).startsWith(here + sep))).toEqual([])
    expect(atLoad.sort()).toEqual(['../../kit/decor.js', '@hypercomb/core'])
    expect(bee).toContain('import(\'./seal-decor.js\')')
    for (const word of WORDS) expect(bee).toContain(`import('./seals/${word}.js')`)

    for (const path of sourcesHere().filter(path => !/\.(drone|spec)\.ts$/.test(path))) {
      expect(readFileSync(path, 'utf8'), path).not.toMatch(/\bioc\b[\s\S]{0,8}\bregister\s*\(|whenReady\s*\(/)
    }
  })

  it('imports nothing from another artifact', () => {
    const strays = sourcesHere().flatMap(path => named(readFileSync(path, 'utf8'))
      .filter(spec => spec.startsWith('.'))
      .map(spec => resolve(dirname(path), spec))
      .filter(to => to.startsWith(ARTIFACTS + sep) && !to.startsWith(here + sep))
      .map(to => `${path} → ${to}`))
    expect(strays).toEqual([])
  })
})
