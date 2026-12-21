// games/bubble/parts/built-in.spec.ts
//
// The built-in rows: the standard section, the eight worlds in order, and
// every item with the words the screens show. The drawn items weigh what
// POWER_UP_WEIGHTS says, so a plan's draw is the flat game's draw.

import { describe, expect, it } from 'vitest'
import { POWER_UP_KINDS, POWER_UP_WEIGHTS } from '../engine/constants.js'
import { Random } from '../engine/random.js'
import type { DrawnPowerUp, PlannedItem } from '../engine/types.js'
import { ITEM_EFFECTS } from '../engine/types.js'
import { WORLDS } from '../rounds/worlds.js'
import { BUILT_IN_ITEMS, BUILT_IN_WORLDS, STANDARD_SECTION, builtInTexts } from './built-in.js'
import { composeParts } from './compose.js'
import { canonicalPartText, readPartText, type PlaceMark } from './parts-format.js'
import { partsContext, signText, supplierOf } from './parts-fixture.test.js'
import { planCampaign } from './plan.js'

/** The built-in rows, composed and planned as the overlay does. */
async function builtInPlan() {
  const context = partsContext()
  const catalog = await composeParts([supplierOf('built-in', 'built-in', () => builtInTexts(context))], context)
  return { catalog, planned: planCampaign(catalog) }
}

/** The items a plan's rounds grow, as the game picks them: weight above 0, in POWER_UP_KINDS' order. */
const growable = (items: readonly PlannedItem[]): PlannedItem[] => {
  const order = (item: PlannedItem): number => POWER_UP_KINDS.indexOf(item.effect as DrawnPowerUp)
  return items.filter(item => item.weight > 0 && order(item) >= 0).sort((a, b) => order(a) - order(b))
}

/** One draw by weight from a seeded stream, leaving out the dandelion where no warp is allowed. */
function draw<T>(entries: readonly T[], weightOf: (entry: T) => number, seed: number): T {
  const random = new Random(seed)
  const total = entries.reduce((sum, entry) => sum + weightOf(entry), 0)
  let roll = random.range(0, total)
  for (const entry of entries) {
    roll -= weightOf(entry)
    if (roll < 0) return entry
  }
  return entries[entries.length - 1]
}

describe('the built-in rows', () => {
  it('read clean, with no round among them', async () => {
    const texts = await builtInTexts(partsContext())
    for (const text of texts) expect(readPartText(text).problems, text.split('\n')[0]).toEqual([])
    expect(texts.filter(text => text.startsWith('bubblebee:round'))).toEqual([])
    const { catalog } = await builtInPlan()
    expect(catalog.refused).toEqual([])
  })

  it('give the standard section and the eight worlds, each placed in WORLDS order by an order mark on its row', async () => {
    const texts = await builtInTexts(partsContext())
    expect(texts[0]).toBe(canonicalPartText('section', STANDARD_SECTION))
    expect(BUILT_IN_WORLDS.map(world => [world.id, world.name, world.look, world.section]))
      .toEqual(WORLDS.map(world => [world.id, world.name, world.id, 'standard']))
    const marks = texts.filter(text => text.startsWith('bubblebee:place')).map(text => readPartText(text).value as PlaceMark)
    expect(marks).toEqual(BUILT_IN_WORLDS.map((world, index) => ({
      part: signText(canonicalPartText('world', world)), world: world.id, at: { kind: 'order', order: index + 1 },
    })))
  })

  it('supply no rounds, so with every pack off no world is complete and the game plays flat', async () => {
    const { planned } = await builtInPlan()
    expect(planned.plan).toBeNull()
    expect(planned.notes).toEqual(WORLDS.map(world => `${world.name} left out: slot 1 has no round; slot 5 has no round; slot 10 has no round; slot 15 has no round; slot 20 has no round; its easy pool has no round; its hard pool has no round`))
  })

  it('carry an item for every effect, the items present even without a plan', async () => {
    expect([...BUILT_IN_ITEMS.map(item => item.effect)].sort()).toEqual([...ITEM_EFFECTS].sort())
    for (const item of BUILT_IN_ITEMS) {
      expect(item.id).toBe(item.effect)
      expect(item.look).toBe(item.effect)
    }
    const { planned } = await builtInPlan()
    expect(planned.items.map(item => item.id).sort()).toEqual(BUILT_IN_ITEMS.map(item => item.id).sort())
  })

  it('reproduce POWER_UP_WEIGHTS\' draws over 1000 seeds, with a warp allowed and not', async () => {
    const { planned } = await builtInPlan()
    const rows = growable(planned.items)
    expect(rows.map(row => row.effect)).toEqual(POWER_UP_KINDS)
    for (const allowWarp of [true, false]) {
      const kinds = POWER_UP_KINDS.filter(kind => allowWarp || kind !== 'dandelion')
      const items = rows.filter(row => allowWarp || row.effect !== 'dandelion')
      for (let seed = 1; seed <= 1000; seed++) {
        expect(draw(items, item => item.weight, seed).effect, `seed ${seed}`).toBe(draw(kinds, kind => POWER_UP_WEIGHTS[kind], seed))
      }
    }
  })

  it('give the hushbell weight 0 and its words: never by chance, and no number that can go stale', () => {
    const row = BUILT_IN_ITEMS.find(item => item.id === 'hushbell')
    expect(row).toEqual({ id: 'hushbell', name: 'Hushbell', does: 'Trapped pests sleep far longer', effect: 'hushbell', look: 'hushbell', weight: 0 })
    expect(row!.does.length).toBeLessThanOrEqual(60)
    expect(row!.does).not.toMatch(/\d/)
  })

  it('give the waggle compass weight 0 and its words', () => {
    const row = BUILT_IN_ITEMS.find(item => item.id === 'waggle-compass')
    expect(row).toEqual({
      id: 'waggle-compass', name: 'Waggle compass', does: 'Stinger bubbles you pop fire at pests up, down, left, right',
      effect: 'waggle-compass', look: 'waggle-compass', weight: 0,
    })
    expect(row!.does.length).toBeLessThanOrEqual(60)
    expect(row!.does).not.toMatch(/\d/)
  })

  it('give the reed pipe weight 0 and its words', () => {
    const row = BUILT_IN_ITEMS.find(item => item.id === 'reed-pipe')
    expect(row).toEqual({
      id: 'reed-pipe', name: 'Reed pipe', does: 'Lets your bubbles fly Medium or Long; switch as you play',
      effect: 'reed-pipe', look: 'reed-pipe', weight: 0,
    })
    expect(row!.does.length).toBeLessThanOrEqual(60)
    expect(row!.does).not.toMatch(/\d/)
  })

  it('say what the wings and their bar do', () => {
    expect(BUILT_IN_ITEMS.find(item => item.id === 'wings')!.does).toBe('hold jump in the air to spend one tank of flight')
  })
})
