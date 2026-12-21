// @vitest-environment node
//
// scripts/journal-harness/fixtures.spec.ts
//
// What a run captures (CT10): the fixtures the plan asks for, four viewports
// on two builds, eight stills a fixture; and where a run may write.

import { describe, expect, it } from 'vitest'
import { resolve, sep } from 'node:path'
import { ALL_FIXTURES, BUILDS, FIXTURES, LEVEL_PREFIX, MS3_ROOMS, MS3_ROOM_FIXTURES, VIEWPORTS, fixtureNamed, levelFixture, stillPath, type Fixture, type FixtureTile } from './fixtures.js'
import { BUNDLE_DIR, HARNESS, HOST, OUT, PORT, ROOT, assertIgnored, labelDir } from './paths.js'

const slashed = (path: string): string => path.split(sep).join('/')

describe('what is captured', () => {
  it('has CT10\'s four viewports, named by their size', () => {
    expect(VIEWPORTS.map(v => [v.width, v.height])).toEqual([[375, 812], [768, 1024], [1440, 900], [1920, 1080]])
    for (const viewport of VIEWPORTS) expect(viewport.name).toBe(`${viewport.width}x${viewport.height}`)
  })

  it('has the two Pixis a participant can be on', () => {
    expect([...BUILDS]).toEqual(['eval', 'noeval'])
  })

  it('has the default journal, the sheet alone, and a device with no float colour buffer', () => {
    expect(fixtureNamed('default')?.at).toEqual(['cigar-journal'])
    expect(fixtureNamed('sheet')?.at).toEqual(['cigar-journal', 'scroll'])
    const noFloat = FIXTURES.filter(fixture => fixture.floatColourBuffer === false)
    expect(noFloat.map(fixture => fixture.name)).toEqual(['no-float'])
    // Every other fixture leaves the device as it is.
    for (const fixture of FIXTURES) if (fixture.name !== 'no-float') expect(fixture.floatColourBuffer, fixture.name).toBeUndefined()
  })

  it('names each fixture once, in a word that is a folder and a query value as it stands', () => {
    expect(new Set(FIXTURES.map(fixture => fixture.name)).size).toBe(FIXTURES.length)
    for (const fixture of FIXTURES) {
      expect(fixture.name).toMatch(/^[a-z][a-z0-9-]*$/)
      expect(encodeURIComponent(fixture.name)).toBe(fixture.name)
      expect(fixture.says.length).toBeGreaterThan(10)
    }
  })

  it('opens every fixture on a tile its hive holds', () => {
    for (const fixture of FIXTURES) {
      let tiles: readonly FixtureTile[] = fixture.tiles
      for (const segment of fixture.at) {
        const tile = tiles.find(candidate => candidate.name === segment)
        expect(tile, `${fixture.name}: ${fixture.at.join('/')}`).toBeDefined()
        tiles = tile?.children ?? []
      }
    }
  })

  it('gives the sheet words to be read by, where V2 is measured', () => {
    expect(fixtureNamed('default')?.tiles[0]?.page).toBeUndefined()
    expect(fixtureNamed('written')?.tiles[0]?.page).toMatch(/robusto/)
    expect(fixtureNamed('sheet')?.tiles[0]?.children?.[0]?.page).toMatch(/Wrapper: Habano/)
  })

  it('makes eight stills a fixture, each in a file of its own', () => {
    for (const fixture of FIXTURES) {
      const files = VIEWPORTS.flatMap(viewport => BUILDS.map(build => stillPath(fixture.name, viewport.name, build)))
      expect(files.length).toBe(8)
      expect(new Set(files).size).toBe(8)
      for (const file of files) expect(file.startsWith(`${fixture.name}/`)).toBe(true)
    }
    expect(stillPath('default', '1440x900', 'noeval')).toBe('default/1440x900-noeval.png')
    expect(stillPath('default', '1440x900', 'eval', 'smoke-off')).toBe('default/1440x900-eval.smoke-off.png')
  })
})

describe('milestone MS3: every setting, and every artifact at its own level', () => {
  const opensOnItsHive = (fixture: Fixture): void => {
    let tiles: readonly FixtureTile[] = fixture.tiles
    for (const segment of fixture.at) {
      const tile = tiles.find(candidate => candidate.name === segment)
      expect(tile, `${fixture.name}: ${fixture.at.join('/')}`).toBeDefined()
      tiles = tile?.children ?? []
    }
  }

  it('stands the default journal in each room besides the desk, blank and written', () => {
    expect([...MS3_ROOMS]).toEqual(['terrace', 'humidor-room', 'evening-lounge'])
    expect(MS3_ROOM_FIXTURES.map(fixture => fixture.name)).toEqual(MS3_ROOMS.flatMap(room => [`room-${room}`, `room-${room}-written`]))
    for (const fixture of MS3_ROOM_FIXTURES) {
      expect(fixture.at).toEqual(['cigar-journal'])
      expect(fixture.arrangement, fixture.name).toBeUndefined()
      expect(fixture.room && fixture.name.startsWith(`room-${fixture.room}`), fixture.name).toBe(true)
      expect(fixture.tiles[0]?.page === undefined, fixture.name).toBe(!fixture.name.endsWith('-written'))
      expect(fixtureNamed(fixture.name)).toBe(fixture)
      opensOnItsHive(fixture)
    }
  })

  it('leaves every plain run as it was: no room fixture is captured unasked', () => {
    for (const fixture of FIXTURES) expect(fixture.room, fixture.name).toBeUndefined()
    expect(new Set(ALL_FIXTURES.map(fixture => fixture.name)).size).toBe(ALL_FIXTURES.length)
  })

  it('opens an artifact\'s own level on its own tile under the journal, made on asking', () => {
    const stamp = fixtureNamed('level-stamp')
    expect(stamp).toEqual(levelFixture('stamp'))
    expect(stamp?.at).toEqual(['cigar-journal', 'stamp'])
    expect(stamp?.name).toBe(`${LEVEL_PREFIX}stamp`)
    opensOnItsHive(stamp!)
    expect(fixtureNamed('level-humidor')?.at).toEqual(['cigar-journal', 'humidor'])
    // Only a word that is a folder and a query value as it stands.
    for (const name of ['level-', 'level-Stamp', 'level-a b', 'level-../x', 'level-1st']) expect(fixtureNamed(name), name).toBeUndefined()
  })
})

describe('where a run writes', () => {
  it('writes under the repository\'s ignored scratch folder, one level above the monorepo root', () => {
    expect(slashed(OUT)).toBe(`${slashed(resolve(ROOT, '..'))}/.tmp/journal-harness`)
    expect(slashed(BUNDLE_DIR)).toBe(`${slashed(OUT)}/bundle`)
    expect(slashed(HARNESS)).toBe(`${slashed(ROOT)}/scripts/journal-harness`)
  })

  it('serves on loopback, port 4352', () => {
    expect(HOST).toBe('127.0.0.1')
    expect(PORT).toBe(4352)
  })

  it('gives a run a folder of its own under the output', () => {
    expect(slashed(labelDir('before'))).toBe(`${slashed(OUT)}/before`)
    expect(slashed(labelDir('after-w1.2_b'))).toBe(`${slashed(OUT)}/after-w1.2_b`)
  })

  it('refuses a label that would land on another folder or climb out', () => {
    // `.partial` and `.replaced` are another label's run on its way in (run-folder.ts).
    for (const label of ['bundle', 'baseline', 'sheets', '', '..', '../x', 'a/b', 'a\\b', '.hidden', 'Before', 'has space', 'before.partial', 'before.replaced']) {
      expect(() => labelDir(label), label).toThrow(/not a usable label/)
    }
  })

  it('writes only where git ignores, asked of git itself', () => {
    expect(() => assertIgnored(OUT)).not.toThrow()
    expect(() => assertIgnored(labelDir('before'))).not.toThrow()
    expect(() => assertIgnored(BUNDLE_DIR)).not.toThrow()
    // The sources beside this spec are not ignored: nothing may be written there.
    expect(() => assertIgnored(HARNESS)).toThrow(/not ignored by git/)
    expect(() => assertIgnored(resolve(HARNESS, 'stills'))).toThrow(/not ignored by git/)
  })
})
