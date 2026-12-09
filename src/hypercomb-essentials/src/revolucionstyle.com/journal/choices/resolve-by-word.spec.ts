// AN ASPECT WORD FINDS ITS ARTIFACT BY LOOKUP (CT6).
//
// The registry is asked for the word; whatever was registered under it
// answers. Nothing decides by WHICH word it is, so a word nobody has written
// any code for works the day an artifact is registered under it.
//
// TWO PLACES THE CODE DOES NOT YET DO WHAT CT6 SAYS, each held here as a
// count that may only fall: the scene's layout places `cigar` by name, and
// the view is handed a written list of traits instead of the registry's.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { DecorRegistry, JOURNAL_TRAITS, decorWords, type DecorArtifact } from '../../decor/decor.js'
import { ASPECT_WORDS, choiceLabelKey, choiceListName } from './choice-list.js'
import { isValueId } from '../../cigar/cigar-words.js'

/** A stand-in: something registered under a word, never made. */
const artifact = (name: string, label = name): DecorArtifact =>
  ({ name, label, make: () => { throw new Error('not made in a spec') } })

const registryOf = (...artifacts: DecorArtifact[]): DecorRegistry => {
  const registry = new DecorRegistry()
  for (const one of artifacts) registry.add(one)
  return registry
}

/** How the scene asks which of a tile's traits it can show (journal-scene.drone.ts). */
const shown = (registry: DecorRegistry, traits: readonly string[], ownName = 'journal'): string[] =>
  decorWords(traits, ownName, word => !!registry.named(word))

describe('an aspect word resolves to its artifact by registry lookup', () => {
  it('every word of the vocabulary finds what was registered under it', () => {
    const made = ASPECT_WORDS.map(word => artifact(word))
    const registry = registryOf(...made)
    ASPECT_WORDS.forEach((word, at) => expect(registry.named(word)).toBe(made[at]))
    expect(registry.gather(ASPECT_WORDS)).toEqual(made)
  })

  it('what answers is whatever was registered last under the word, not something the word implies', () => {
    // The same maker under every word: the word is only the key it is kept by.
    const make = (): never => { throw new Error('not made in a spec') }
    const registry = new DecorRegistry()
    for (const word of ASPECT_WORDS) registry.add({ name: word, label: `first ${word}`, make })
    for (const word of ASPECT_WORDS) expect(registry.named(word)?.label).toBe(`first ${word}`)
    // Another module registers its own artifact for one word; only that word changes.
    registry.add({ name: 'vitola', label: 'a dedicated vitola', make })
    for (const word of ASPECT_WORDS) {
      expect(registry.named(word)?.label).toBe(word === 'vitola' ? 'a dedicated vitola' : `first ${word}`)
    }
    expect(registry.names()).toEqual([...ASPECT_WORDS])
  })

  it('a word with nothing registered resolves to nothing, and to its artifact once one is', () => {
    const registry = registryOf(artifact('cigar'), artifact('scroll'))
    expect(registry.named('cut')).toBeUndefined()
    expect(registry.gather(['cigar', 'cut', 'scroll']).map(one => one.name)).toEqual(['cigar', 'scroll'])
    expect(shown(registry, ['cigar', 'cut', 'scroll'])).toEqual(['cigar', 'scroll'])

    let changes = 0
    registry.addEventListener('change', () => changes++)
    const cut = artifact('cut')
    registry.add(cut)
    expect(changes).toBe(1)
    expect(registry.named('cut')).toBe(cut)
    expect(shown(registry, ['cigar', 'cut', 'scroll'])).toEqual(['cigar', 'cut', 'scroll'])
  })

  it('a word this build has never heard of resolves the same way', () => {
    const word = 'aroma'
    expect((ASPECT_WORDS as readonly string[]).includes(word)).toBe(false)
    const aroma = artifact(word)
    const registry = registryOf(artifact('cigar'), aroma)
    expect(registry.named(word)).toBe(aroma)
    expect(shown(registry, ['Aroma', 'cigar'])).toEqual(['aroma', 'cigar'])
    // A tile of that name is that artifact alone, like any other.
    expect(shown(registry, ['cigar'], 'Aroma')).toEqual(['aroma'])
    // And its answers have a list and its labels a key, from the word alone.
    expect(choiceListName(word)).toBe('aroma')
    const smoky = 'smoky'
    if (!isValueId(smoky)) throw new Error('not an id')
    expect(choiceLabelKey(word, smoky)).toBe('journal.choice.aroma.smoky')
  })
})

// ── reading the code ──────────────────────────────────────────────────
//
// The two blocks below judge source files. They are read as TypeScript, not
// as text: a comment is never judged, a literal counts whichever quote it is
// written in (', " or `), and an object's key is told from a parameter's name.

const here = (path: string): string => fileURLToPath(new URL(path, import.meta.url))

const DECOR = here('../../decor/')
const VOCABULARY: ReadonlySet<string> = new Set(ASPECT_WORDS)

const parsed = (path: string): ts.SourceFile =>
  ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.ES2022, true)

const each = (node: ts.Node, visit: (node: ts.Node) => void): void => {
  visit(node)
  node.forEachChild(child => each(child, visit))
}

/** Where the code names a word of the vocabulary: `<file>:<line> <what>`. */
interface Named {
  readonly word: string
  /** `literal`: the word as a string. `table`: an object keyed by words. */
  readonly how: 'literal' | 'table'
  readonly at: string
}

const namedIn = (path: string, file = parsed(path)): Named[] => {
  const name = relative(DECOR, path).replace(/\\/g, '/')
  const at = (node: ts.Node): string => `${name}:${file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1}`
  const out: Named[] = []
  each(file, node => {
    // 'cigar', "cigar", `cigar`: compared, passed, switched on, or a quoted key.
    if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && VOCABULARY.has(node.text)) {
      out.push({ word: node.text, how: 'literal', at: `${at(node)} '${node.text}'` })
    }
    // { cigar: …, scroll: … }: a table keyed by word, which is a switch
    // written as data. ONE such key alone is not judged: `light` is also a
    // setting's own field (kit/decor.ts) and `draw` an ordinary verb, so a
    // lone key says nothing about the word. Two words side by side do.
    if (ts.isObjectLiteralExpression(node)) {
      const keys = new Set<string>()
      for (const property of node.properties) {
        const key = property.name
        if (key && ts.isIdentifier(key) && VOCABULARY.has(key.text)) keys.add(key.text)
      }
      if (keys.size > 1) {
        const words = [...keys].join(', ')
        for (const word of keys) out.push({ word, how: 'table', at: `${at(node)} { ${words} }` })
      }
    }
  })
  return out
}

/** How many times the code uses a name (an import of it counts once). */
const usesOf = (path: string, identifier: string): number => {
  let uses = 0
  each(parsed(path), node => { if (ts.isIdentifier(node) && node.text === identifier) uses++ })
  return uses
}

/** Every source file under a directory that is not a spec or a declaration. */
const sourcesUnder = (directory: string): string[] =>
  !existsSync(directory) ? [] : (readdirSync(directory, { recursive: true }) as string[])
    .filter(name => name.endsWith('.ts') && !name.endsWith('.spec.ts') && !name.endsWith('.d.ts'))
    .map(name => join(directory, name))
    .sort()

/**
 * THE FILES THAT ARE THE SCENE: what shows a tile's artifacts, as opposed to
 * what an artifact is (an artifact's own files name their own word, and
 * should). Today three files beside each other; after the carve everything
 * under `decor/scene/` (the drone, the queen, the seams the layout moves
 * into, CT11) and under `decor/stage/` (CT2). Both layouts are read, so the
 * count below follows the code when it moves and cannot fall by moving.
 */
const sceneFiles = (): string[] => [
  ...['journal-scene.drone.ts', 'journal.queen.ts', 'decor-stage.ts'].map(name => join(DECOR, name)).filter(path => existsSync(path)),
  ...sourcesUnder(join(DECOR, 'scene')),
  ...sourcesUnder(join(DECOR, 'stage')),
]

describe('the registry can name every word it shows', () => {
  it('names every word registered, in the order registered', () => {
    const registry = registryOf(...ASPECT_WORDS.map(word => artifact(word)))
    expect(registry.names()).toEqual([...ASPECT_WORDS])
    registry.add(artifact('aroma'))
    expect(registry.names()).toEqual([...ASPECT_WORDS, 'aroma'])
  })

  it("today's view asks for the first ten words of the vocabulary and no more", () => {
    // Two lists of the same words, held together here so they cannot drift.
    expect([...JOURNAL_TRAITS]).toEqual(ASPECT_WORDS.slice(0, 10))
    for (const word of ['cut', 'light', 'moment']) {
      expect((JOURNAL_TRAITS as readonly string[]).includes(word)).toBe(false)
    }
  })

  it('KNOWN DEBT: the view is still handed a written list, not what is registered', () => {
    // CT6 says the view's trait list is derived from what is registered. It
    // is not yet: the queen registers the view with the constant
    // `JOURNAL_TRAITS` (one import, one use). The registry can already answer
    // (`names()`, above); the scene steward makes the queen ask it. May only
    // fall: at none, delete this case and the pin above with the constant.
    const queen = sceneFiles().find(path => path.endsWith('journal.queen.ts'))
    expect(queen, 'the journal queen moved: point this spec at it').toBeDefined()
    expect(usesOf(queen!, 'JOURNAL_TRAITS')).toBeLessThanOrEqual(2)
  })
})

describe('nothing needs a switch on the word', () => {
  it('the words file and the choices file decide nothing by which word it is', () => {
    const fold = here('../../cigar/cigar-words.ts')
    const choices = here('./choice-list.ts')
    for (const path of [fold, choices]) {
      let switches = 0
      each(parsed(path), node => { if (ts.isSwitchStatement(node)) switches++ })
      expect(switches).toBe(0)
    }
    // The fold names no word at all.
    expect(namedIn(fold)).toEqual([])
    // The choices file names each word once: in the vocabulary list itself.
    const named = namedIn(choices)
    expect(named.map(one => one.how)).toEqual(ASPECT_WORDS.map(() => 'literal'))
    expect(named.map(one => one.word)).toEqual([...ASPECT_WORDS])
  })

  it('the reading sees a word in any quote and a table keyed by words, and nothing else', () => {
    // The judge is judged first, on code written to be caught.
    const path = join(DECOR, 'scene', 'written-for-this-spec.ts')
    const read = (text: string): string[] =>
      namedIn(path, ts.createSourceFile(path, text, ts.ScriptTarget.ES2022, true)).map(one => `${one.how} ${one.word}`)
    expect(read("if (name === 'cigar') place(name)")).toEqual(['literal cigar'])
    expect(read('if (name === "scroll") place(name)')).toEqual(['literal scroll'])
    expect(read('if (name === `vitola`) place(name)')).toEqual(['literal vitola'])
    expect(read("switch (name) { case 'cut': break }")).toEqual(['literal cut'])
    expect(read("const spots = { 'burn': 1 }")).toEqual(['literal burn'])
    expect(read('const spots = { cigar: header, scroll: desk, other: 1 }')).toEqual(['table cigar', 'table scroll'])
    expect(read('const spots = { cigar, moment() {} }')).toEqual(['table cigar', 'table moment'])
    // Not a decision by word: a comment, a longer text, one field that
    // happens to be spelled like a word, a parameter, a member, a type.
    expect(read("// 'cigar'\n/* { cigar: 1, scroll: 2 } */")).toEqual([])
    expect(read("const title = 'cigar journal'; const key = `${word}cigar`")).toEqual([])
    expect(read('apply({ light: setting.light, ground: setting.ground })')).toEqual([])
    expect(read('function lit(light: Light, draw: () => void): void { stage.light = light; draw() }')).toEqual([])
    expect(read('interface Spots { cigar: Spot; scroll: Spot }')).toEqual([])
  })

  it('the scene finds its artifacts without naming a word', () => {
    const files = sceneFiles()
    // Never an empty reading: the drone and a stage are always among them.
    expect(files.some(path => path.endsWith('journal-scene.drone.ts')), 'the scene drone moved: point this spec at it').toBe(true)
    expect(files.some(path => path.endsWith('decor-stage.ts') || path.startsWith(join(DECOR, 'stage'))), 'the stage moved: point this spec at it').toBe(true)

    const named = files.flatMap(path => namedIn(path))
    // KNOWN DEBT, MAY ONLY FALL. Resolving is already pure lookup. What is
    // left is the header's LAYOUT, which places `cigar` by name in four
    // places; a role on the artifact replaces that (CT1 `header`, the layout
    // seam). The four are counted across every file of the scene, so moving
    // them into a seam is not paying them down.
    const debt = named.filter(one => one.word === 'cigar' && one.how === 'literal')
    expect(debt.length, debt.map(one => one.at).join('\n')).toBeLessThanOrEqual(4)
    // No other word is ever named, and no table is ever keyed by words.
    expect(named.filter(one => !debt.includes(one)).map(one => one.at)).toEqual([])
  })
})
