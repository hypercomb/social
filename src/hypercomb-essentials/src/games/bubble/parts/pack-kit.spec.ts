// games/bubble/parts/pack-kit.spec.ts
//
// The kit turns what a pack authors into rows, each placed part followed by
// the mark that names it by signature. Composed and planned, a world pack is
// the world it describes.

import { describe, expect, it } from 'vitest'
import type { KeepsakeSetRow, LadderRow } from '../engine/types.js'
import { MEADOW_ROUNDS } from '../rounds/meadow.js'
import { POND_ROUNDS } from '../rounds/pond.js'
import type { RoundDefinition } from '../rounds/round-format.js'
import { ROYAL_CHAMBER_ROUNDS } from '../rounds/royal-chamber.js'
import { composeParts } from './compose.js'
import { packKit } from './pack-kit.js'
import { readPartText, type WorldPackSource } from './parts-format.js'
import { MINI_SECTION, MINI_WORLD, partsContext, signText, supplierOf, textOf } from './parts-fixture.test.js'
import { planCampaign } from './plan.js'

const LADDER: LadderRow = {
  id: 'meadow-ladder', steps: [{ look: 'clover-bun', value: 300 }, { look: 'clover-bun', value: 400 }, { look: 'clover-bun', value: 500 }],
  large: { look: 'meadow-hamper', base: 5000, perClimb: 500 },
}
const PACK: WorldPackSource = {
  world: MINI_WORLD, order: 1,
  fixed: { 5: MEADOW_ROUNDS[4], 1: MEADOW_ROUNDS[0] },
  easy: [MEADOW_ROUNDS[1], MEADOW_ROUNDS[2]], hard: [MEADOW_ROUNDS[3]],
  bonus: [], gem: null, ladder: LADDER, offer: { item: 'wings', price: 6, world: 'meadow' },
}

/** Each row's header and, for a mark, where it says. */
const shape = (texts: readonly string[]): string[] => texts.map(text => {
  const reading = readPartText(text)
  expect(reading.problems).toEqual([])
  return reading.kind === 'place' ? `place ${text.split('\n').at(-1)}` : String(reading.kind)
})

describe('worldPackTexts', () => {
  it('writes the world and its order, each slot in order, the pools, the ladder, each with its mark, then the offer', async () => {
    const texts = await packKit.worldPackTexts('meadow', PACK, partsContext())
    expect(shape(texts)).toEqual([
      'world', 'place at: order 1',
      'round', 'place at: slot 1', 'round', 'place at: slot 5',
      'round', 'place at: tier easy', 'round', 'place at: tier easy', 'round', 'place at: tier hard',
      'ladder', 'place at: ladder',
      'offer',
    ])
    for (let index = 0; index < texts.length - 1; index += 2) {
      expect(readPartText(texts[index + 1]).value).toMatchObject({ part: signText(texts[index]), world: 'meadow' })
    }
  })

  it('signs a round as the catalog will: an old `spark` is the stinger it became', async () => {
    const pond = POND_ROUNDS.find(round => round.special === 'stinger') as RoundDefinition
    const spark = { ...pond, special: 'spark' } as RoundDefinition
    const texts = await packKit.worldPackTexts('pond', { ...PACK, world: undefined, order: undefined, fixed: { 5: spark }, easy: [], hard: [], ladder: null, offer: null }, partsContext())
    expect(texts[0]).toBe(textOf('round', pond))
    expect(readPartText(texts[1]).value).toMatchObject({ part: signText(textOf('round', pond)) })
  })

  it('composes and plans to the world it describes', async () => {
    const context = partsContext()
    const texts = await packKit.worldPackTexts('meadow', { ...PACK, offer: null }, context)
    const catalog = await composeParts([supplierOf('p', 'pack', [textOf('section', MINI_SECTION), ...texts])], context)
    expect(catalog.refused).toEqual([])
    const planned = planCampaign(catalog)
    expect(planned.notes).toEqual([])
    const world = planned.plan!.worlds[0]
    expect(world.fixed[5].definition).toEqual(MEADOW_ROUNDS[4])
    expect(world.ladder).toEqual(LADDER)
  })
})

describe('the room kits', () => {
  it('writes a boss row and its mark, keeping the row\'s own health or none', async () => {
    const room = ROYAL_CHAMBER_ROUNDS[4]
    const texts = await packKit.bossPackTexts([{ world: 'royal-chamber', class: 'main', room }], partsContext())
    expect(shape(texts)).toEqual(['boss', 'place at: boss'])
    expect(texts[0]).toContain('class: main')
    // A room that names no boss has the wax moth.
    expect(texts[0]).toContain('boss: wax-moth')
    expect(texts[0]).not.toContain('health:')
    const healthy = await packKit.bossPackTexts([{ world: 'royal-chamber', class: 'main', health: 30, room }], partsContext())
    expect(healthy[0]).toContain('health: 30')
  })

  it('writes a maze and a keepsake set, each with its mark', async () => {
    const maze = { id: 'meadow-maze', name: 'Clean Comb', world: 'meadow' as const, map: ['@...........$'], clock: 20 }
    expect(shape(await packKit.mazePackTexts([{ world: 'meadow', maze }], partsContext()))).toEqual(['maze', 'place at: maze'])
    const set: KeepsakeSetRow = {
      id: 'meadow-keepsakes',
      keepsakes: [{ look: 'buttercup-locket', name: 'Buttercup locket' }, { look: 'grass-whistle', name: 'Grass whistle' }, { look: 'ladybird-button', name: 'Ladybird button' }],
    }
    expect(shape(await packKit.keepsakePackTexts([{ world: 'meadow', set }], partsContext()))).toEqual(['keepsakes', 'place at: keepsakes'])
  })
})
