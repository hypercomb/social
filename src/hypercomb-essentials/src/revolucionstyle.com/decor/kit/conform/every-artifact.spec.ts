// revolucionstyle.com/decor/kit/conform/every-artifact.spec.ts
//
// EVERY SHIPPED ARTIFACT, UNDER THE CONTRACT AS IT IS NOW (version 5,
// W3-R01). Version 5 added seats and nothing an artifact must say, so every
// artifact of Waves 0 to 2 conforms as it stands, unchanged.
//
// This walks the artifacts directory, so one that arrives later is held to
// the same without being added here:
//
//   - each directory states an artifact (or a maker of them and the specs
//     it is made from, as the seals do) and the fixtures it is shown with;
//   - each conforms as stated (`conformDecor` with nothing lent). Being
//     MADE, stepped, set and let go under the same check is each artifact's
//     own spec, with the libraries it is lent there;
//   - no artifact imports another: a seat is filled by the frame, never by
//     its host reaching for its guest (D-38).

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { DECOR_CONTRACT_VERSION, conformDecor, type DecorArtifact, type DecorFixture } from '../decor.js'

const here = dirname(fileURLToPath(import.meta.url))
const ARTIFACTS = resolve(here, '..', '..', 'artifacts')

/** Every artifact directory, by name. */
const DIRECTORIES = readdirSync(ARTIFACTS).filter(name => statSync(join(ARTIFACTS, name)).isDirectory()).sort()

const bring = (...parts: string[]): Promise<Record<string, unknown>> =>
  import(/* @vite-ignore */ pathToFileURL(join(ARTIFACTS, ...parts)).href) as Promise<Record<string, unknown>>
const isArtifact = (value: unknown): value is DecorArtifact =>
  !!value && typeof value === 'object' && typeof (value as DecorArtifact).name === 'string' && typeof (value as DecorArtifact).make === 'function'
const camel = (name: string): string => name.replace(/-(\w)/g, (_dash, letter: string) => letter.toUpperCase())

/** What a directory ships: its artifacts and the fixtures they are shown with. */
async function shipped(directory: string): Promise<{ artifacts: DecorArtifact[]; fixtures: readonly DecorFixture[] | undefined }> {
  const decor = await bring(directory, `${directory}-decor.ts`)
  const fixtures = (await bring(directory, `${directory}.fixtures.ts`))[`${camel(directory)}Fixtures`] as readonly DecorFixture[] | undefined
  const stated = decor[`${camel(directory)}Decor`]
  if (isArtifact(stated)) return { artifacts: [stated], fixtures }
  if (typeof stated !== 'function') return { artifacts: [], fixtures }
  // A maker of artifacts: one for each spec in the directory beside it.
  const specs = Object.values(await bring(directory, `${directory}s`, 'index.ts'))
    .filter(spec => !!spec && typeof spec === 'object' && typeof (spec as { name?: unknown }).name === 'string')
  return { artifacts: specs.map(spec => (stated as (spec: unknown) => DecorArtifact)(spec)), fixtures }
}

/** Every source of a directory that is not a spec. */
const sourcesOf = (directory: string): string[] =>
  (readdirSync(join(ARTIFACTS, directory), { recursive: true }) as string[])
    .filter(name => name.endsWith('.ts') && !name.endsWith('.spec.ts'))
    .map(name => join(ARTIFACTS, directory, name))
/** Every module a source names, at load or later. */
const namedBy = (source: string): string[] =>
  [...source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"]+)['"]/g)]
    .map(found => found[1]!)

describe('every shipped artifact, under version 5', () => {
  it('is held to the contract as it is now', () => {
    expect(DECOR_CONTRACT_VERSION).toBe(5)
    expect(DIRECTORIES.length).toBeGreaterThanOrEqual(18)
  })

  for (const directory of DIRECTORIES) {
    it(`${directory}: states its artifact and its fixtures, and conforms unchanged`, async () => {
      const { artifacts, fixtures } = await shipped(directory)
      expect(artifacts.length, 'the directory states no artifact').toBeGreaterThan(0)
      expect(Array.isArray(fixtures) && fixtures.length > 0, 'the directory states no fixtures').toBe(true)
      for (const artifact of artifacts) expect(conformDecor(artifact, fixtures!), artifact.name).toEqual([])
    }, 120_000)
  }

  it('no artifact imports another', () => {
    const reaching: string[] = []
    for (const directory of DIRECTORIES) {
      for (const file of sourcesOf(directory)) {
        for (const named of namedBy(readFileSync(file, 'utf8'))) {
          if (!named.startsWith('.')) continue
          const to = relative(ARTIFACTS, resolve(dirname(file), named))
          // Out of the artifacts directory altogether (the kit, the look): fine.
          if (to.startsWith('..')) continue
          const other = to.split(sep)[0]!
          if (other !== directory && DIRECTORIES.includes(other)) reaching.push(`${relative(ARTIFACTS, file).split(sep).join('/')} names ${named}`)
        }
      }
    }
    expect(reaching).toEqual([])
  })
})
