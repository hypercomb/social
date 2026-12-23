// The island grew three ways in (the Spine stair, the chart-room door and the
// deer track) and three picture scenes behind them. None of that may change
// what an older save or an older story reads as: the fixtures captured before
// they existed must restore the same path, island facts and found set as
// they did against the story without the new seats, the worked example
// story must still install with all its seats, and every encounter the
// island held before keeps its place in the island's order.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { readAdventureSave } from './adventure-save.js'
import { ISLAND_WAY_SEATS } from '../places/island-ways.js'
import { MOSSBACK_STORY } from '../places/mossback.story.js'
import { SEVENFOLD_VALLEY, worldEncounters } from '../places/rpg-overworld.js'
import { SCENE_STORY } from '../places/scenes.js'
import { installStory, readStoryBundle } from '../places/story-addons.js'
import { STORY } from '../places/story.js'
import { GREENWOOD, sanitizeWorld } from '../places/worlds.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const FIXTURES = JSON.parse(readFileSync(join(HERE, 'old-data.fixtures.json'), 'utf8')) as {
  adventure: Record<'v1' | 'v2' | 'v3', { input: unknown }>
}

/** The island's encounters in the order they had before the new ways, as ids. */
const ENCOUNTERS_BEFORE = [
  'dawn-shrine', 'tide-shrine', 'pyramid-shrine', 'mira', 'oren', 'sela', 'wayfarer-cavern', 'highland-cavern',
  'hollis', 'tamsin', 'ode', 'pell', 'brannoch', 'ilse', 'harl', 'veya', 'orrin', 'grove-plot', 'lakeside-plot',
  'cliff-plot', 'tidewater-plot', 'court-cache', 'pond-cache', 'nook-cache', 'valley-east-sign', 'valley-south-sign',
  'garden-sign', 'chandler-door',
]

const NEW_SEATS = new Set([...SCENE_STORY, ...ISLAND_WAY_SEATS].map(seat => seat.entrance))
const STORY_BEFORE = STORY.filter(seat => !NEW_SEATS.has(seat.entrance))

const restored = (plan: ReturnType<typeof readAdventureSave>): unknown => plan && JSON.parse(JSON.stringify({
  path: plan.path, places: [...plan.places.entries()], found: plan.found, revealed: plan.revealed, source: plan.source,
}))

describe('old island data, after the new ways in', () => {
  it('the new seats are really in the story, and only appended', () => {
    expect(STORY_BEFORE.length).toBe(STORY.length - NEW_SEATS.size)
    expect(STORY.slice(0, STORY_BEFORE.length)).toEqual(STORY_BEFORE)
  })

  it('every saved slot restores the same path, island facts and found set', () => {
    for (const version of ['v1', 'v2', 'v3'] as const) {
      const input = FIXTURES.adventure[version].input
      const now = readAdventureSave(input, STORY)
      expect(now, version).not.toBeNull()
      expect(restored(now), version).toEqual(restored(readAdventureSave(input, STORY_BEFORE)))
    }
  })

  it('the worked example story still installs, every seat its own', () => {
    const bundle = readStoryBundle(MOSSBACK_STORY)!
    expect(bundle).not.toBeNull()
    for (const seat of bundle.seats) expect(NEW_SEATS.has(seat.entrance), seat.entrance).toBe(false)
    const install = installStory(bundle)
    expect(install.ok, install.ok ? '' : install.problem).toBe(true)
    if (install.ok) expect(install.seats).toBe(bundle.seats.length)
  })

  it('a world written before doors had looks still reads back as itself, and the same twice', () => {
    expect(GREENWOOD.doors.some(door => door.look)).toBe(true)
    const old = JSON.parse(JSON.stringify(GREENWOOD, (key, value) => (key === 'look' ? undefined : value)))
    const once = sanitizeWorld(old)
    expect(once).not.toBeNull()
    expect(JSON.stringify(once)).not.toContain('"look"')
    // A round trip: what was written before looks reads back as itself,
    // save the residents' later lines, which the world reader does not keep yet.
    const withoutLater = JSON.parse(JSON.stringify(old, (key, value) => (key === 'later' ? undefined : value)))
    expect(JSON.parse(JSON.stringify(once))).toEqual(withoutLater)
    expect(sanitizeWorld(JSON.parse(JSON.stringify(once)))).toEqual(once)
    expect(worldEncounters(once!).map(encounter => encounter.id)).toEqual(worldEncounters(GREENWOOD).map(encounter => encounter.id))
  })

  it('every encounter the island held before keeps its place', () => {
    const ids = worldEncounters(SEVENFOLD_VALLEY).map(encounter => encounter.id)
    expect(ids.slice(0, ENCOUNTERS_BEFORE.length)).toEqual(ENCOUNTERS_BEFORE)
    expect(ids.slice(ENCOUNTERS_BEFORE.length)).toEqual(expect.arrayContaining(['spine-stair', 'chart-door']))
  })
})
