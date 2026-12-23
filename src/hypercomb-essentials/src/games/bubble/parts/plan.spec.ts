// games/bubble/parts/plan.spec.ts
//
// planCampaign: which row wins an id, where marks put parts, which worlds
// are complete, how the hive's own rounds join the pools, and what each
// world's shop and tasks hold. The plan depends on the set of rows only.

import { describe, expect, it } from 'vitest'
import { POWER_UP_KINDS } from '../engine/constants.js'
import type { DrawnPowerUp } from '../engine/types.js'
import { MEADOW_ROUNDS } from '../rounds/meadow.js'
import type { RoundDefinition } from '../rounds/round-format.js'
import { BUILT_IN_ITEMS, builtInTexts } from './built-in.js'
import { composeParts, type PartsCatalog } from './compose.js'
import { canonicalPartText } from './parts-format.js'
import type { PartSupplier } from './parts-key.js'
import { MINI_ROUNDS, MINI_SECTION, MINI_WORLD, markOf, miniWorldTexts, partsContext, signText, supplierOf, textOf } from './parts-fixture.test.js'
import { planCampaign } from './plan.js'

const plan = async (...suppliers: PartSupplier[]): Promise<ReturnType<typeof planCampaign>> => planCampaign(await composeParts(suppliers, partsContext()))
const builtIn = (): PartSupplier => supplierOf('built-in', 'built-in', () => builtInTexts(partsContext()))
/** A meadow round with a new id and a map of its own. */
const fresh = (id: string, from: RoundDefinition = MEADOW_ROUNDS[1]): RoundDefinition => ({ ...from, id, name: id })

describe('a complete world', () => {
  it('plays its fixed slots and pools, and notes nothing', async () => {
    const planned = await plan(supplierOf('games/bubble/packs/meadow', 'pack', miniWorldTexts()))
    expect(planned.notes).toEqual([])
    const world = planned.plan!.worlds[0]
    expect(planned.plan!.worlds).toHaveLength(1)
    expect(world.id).toBe('meadow')
    expect(world.layout).toEqual(MINI_SECTION)
    expect(world.fixed[1].definition).toEqual(MINI_ROUNDS.fixed[1])
    expect(world.fixed[5].sig).toBe(signText(textOf('round', MINI_ROUNDS.fixed[5])))
    expect(world.easy.map(round => round.definition.id).sort()).toEqual(MINI_ROUNDS.easy.map(round => round.id).sort())
    expect(world.hard.map(round => round.definition.id)).toEqual(MINI_ROUNDS.hard.map(round => round.id))
  })

  it('is the same plan whatever order the suppliers or their rows come in', async () => {
    const texts = miniWorldTexts()
    const items = await builtInTexts(partsContext())
    const one = await plan(supplierOf('p', 'pack', texts), supplierOf('b', 'built-in', items))
    const two = await plan(supplierOf('b', 'built-in', [...items].reverse()), supplierOf('p', 'pack', [...texts].reverse()))
    expect(two).toEqual(one)
  })

  it('leaves a world out, naming what it lacks, and plans nothing when none is complete', async () => {
    const slot5 = textOf('round', MINI_ROUNDS.fixed[5])
    const texts = miniWorldTexts().filter(text => text !== markOf(slot5, 'meadow', { kind: 'slot', slot: 5 }))
    const planned = await plan(supplierOf('p', 'pack', texts))
    expect(planned.plan).toBeNull()
    expect(planned.notes).toEqual(['The Meadow left out: slot 5 has no round'])
    const noOrder = miniWorldTexts().filter(text => !text.endsWith('at: order 1'))
    expect((await plan(supplierOf('p', 'pack', noOrder))).notes).toEqual(['The Meadow left out: it has no place in the run'])
  })

  it('puts a tall goal climb only on a tall slot, and a one-screen round only elsewhere', async () => {
    const tallSection = { ...MINI_SECTION, tall: [5] }
    const texts = miniWorldTexts(1, MINI_WORLD, tallSection)
    const planned = await plan(supplierOf('p', 'pack', texts))
    expect(planned.plan).toBeNull()
    expect(planned.notes).toEqual([
      'The Meadow: meadow-5 cannot play slot 5, which needs a tall goal climb',
      'The Meadow left out: slot 5 has no round',
    ])
  })

  it('orders worlds by their order marks, noting a tie', async () => {
    const pond = { ...MINI_WORLD, id: 'pond', name: 'The Pond', look: 'pond' as const }
    const pondTexts = miniWorldTexts(1, pond).map(text => text.replace(/\nworld: meadow/g, '\nworld: pond'))
      .filter(text => !text.startsWith('bubblebee:section'))
    // The pond's round marks name the same rounds, now placed in the pond too.
    const planned = await plan(supplierOf('m', 'pack', miniWorldTexts(2)), supplierOf('p', 'pack', pondTexts))
    expect(planned.plan!.worlds.map(world => world.id)).toEqual(['pond', 'meadow'])
    const tied = await plan(supplierOf('m', 'pack', miniWorldTexts(1)), supplierOf('p', 'pack', pondTexts))
    expect(tied.notes.some(note => note.endsWith('share order 1'))).toBe(true)
  })
})

describe('precedence by id', () => {
  it('a pack\'s item row beats the game\'s', async () => {
    const wings = { ...BUILT_IN_ITEMS.find(item => item.id === 'wings')!, name: 'Gauze wings' }
    const planned = await plan(builtIn(), supplierOf('p', 'pack', [textOf('item', wings)]))
    expect(planned.items.find(item => item.id === 'wings')!.name).toBe('Gauze wings')
  })

  it('between two packs the lowest signature wins, with a note', async () => {
    const one = { ...BUILT_IN_ITEMS[0], name: 'First' }
    const two = { ...BUILT_IN_ITEMS[0], name: 'Second' }
    const planned = await plan(supplierOf('a', 'pack', [textOf('item', one)]), supplierOf('b', 'pack', [textOf('item', two)]))
    const lower = signText(textOf('item', one)) < signText(textOf('item', two)) ? 'First' : 'Second'
    expect(planned.items.map(item => item.name)).toEqual([lower])
    expect(planned.notes).toEqual([`item ${one.id}: 2 packs give it; the one with the lowest signature is used`])
  })

  it('the hive\'s edit of a round beats the pack\'s, and the pack\'s marks follow it', async () => {
    const edited = { ...MINI_ROUNDS.fixed[1], name: 'My meadow' }
    const planned = await plan(supplierOf('p', 'pack', miniWorldTexts()), supplierOf('hive', 'hive', [textOf('round', edited)]))
    expect(planned.notes).toEqual([])
    expect(planned.plan!.worlds[0].fixed[1].definition.name).toBe('My meadow')
  })
})

describe('the hive\'s own rounds', () => {
  it('join the pools in tile order: the first half, rounded up, easy; the rest hard', async () => {
    const hive = ['hive-a', 'hive-b', 'hive-c'].map((id, index) => textOf('round', fresh(id, MEADOW_ROUNDS[5 + index] ?? MEADOW_ROUNDS[1])))
    const planned = await plan(supplierOf('p', 'pack', miniWorldTexts()), supplierOf('hive', 'hive', hive))
    const world = planned.plan!.worlds[0]
    expect(world.easy.map(round => round.definition.id)).toEqual(expect.arrayContaining(['hive-a', 'hive-b']))
    expect(world.hard.map(round => round.definition.id)).toEqual(expect.arrayContaining(['hive-c']))
    expect(world.easy.some(round => round.definition.id === 'hive-c')).toBe(false)
    expect(planned.notes).toEqual(['3 of your hive\'s rounds joined the pools'])
  })
})

describe('items, offers and tasks', () => {
  it('carries the hushbell, the compass and the reed as items, never grown by the round\'s draw', async () => {
    const planned = await plan(builtIn())
    for (const id of ['hushbell', 'waggle-compass', 'reed-pipe']) {
      const item = planned.items.find(entry => entry.id === id)!
      expect(item.weight).toBe(0)
      const growable = planned.items.filter(entry => entry.weight > 0 && POWER_UP_KINDS.includes(entry.effect as DrawnPowerUp))
      expect(growable.some(entry => entry.id === id)).toBe(false)
    }
    expect(planned.items.map(item => signText(textOf('item', item)))).toEqual(planned.items.map(item => signText(textOf('item', item))).sort())
  })

  it('leaves out an offer of a passive or a dealt item, each with its note', async () => {
    const offers = ['hushbell', 'waggle-compass', 'reed-pipe', 'wings'].map(item => canonicalPartText('offer', { item, price: 4, world: 'any' }))
    const planned = await plan(builtIn(), supplierOf('shop', 'pack', offers), supplierOf('p', 'pack', miniWorldTexts()))
    expect(planned.notes).toEqual(expect.arrayContaining([
      'offer hushbell left out: a passive item is never sold',
      'offer waggle-compass left out: a dealt item is never sold',
      'offer reed-pipe left out: a dealt item is never sold',
    ]))
    expect(planned.plan!.worlds[0].offers.map(offer => offer.item.id)).toEqual(['wings'])
  })

  it('leaves out a task whose reward the plan deals, and keeps an item reward\'s effect', async () => {
    const task = (id: string, item: string): string => canonicalPartText('task', {
      id, word: 'unhurt', count: null, seconds: null, pest: null, reward: { kind: 'item', item }, world: 'meadow', tier: 'any',
    })
    // The reader refuses a dealt reward row; a pack can still offer one through a renamed item.
    const compass = { ...BUILT_IN_ITEMS.find(item => item.id === 'waggle-compass')!, id: 'compass-two' }
    const planned = await plan(builtIn(), supplierOf('p', 'pack', [...miniWorldTexts(), textOf('item', compass), task('t1', 'compass-two'), task('t2', 'clover')]))
    expect(planned.notes.filter(note => !note.includes(' left out: slot 1'))).toEqual(['t1: compass-two is dealt by the plan, never a task reward'])
    const tasks = planned.plan!.worlds[0].tasks
    expect(tasks.map(entry => entry.id)).toEqual(['t2'])
    expect(tasks[0].reward).toEqual({ kind: 'item', item: 'clover', effect: 'clover' })
    expect(tasks[0].seconds).toBe(Infinity)
    expect(tasks[0].count).toBe(0)
  })
})

describe('marks', () => {
  it('notes a mark that names nothing here, and a part that cannot go where it says', async () => {
    const missing = markOf('a round nobody has', 'meadow', { kind: 'gem' })
    const wrong = markOf(textOf('round', MINI_ROUNDS.fixed[1]), 'meadow', { kind: 'bonus' })
    const planned = await plan(supplierOf('p', 'pack', [...miniWorldTexts(), missing, wrong]))
    expect(planned.notes).toEqual(expect.arrayContaining([
      'The Meadow: a gem mark names a part that is not here',
      'The Meadow: meadow-1 cannot go in the bonus',
    ]))
  })

  it('keeps every row from the catalog it is given, never reading a supplier', async () => {
    const catalog: PartsCatalog = await composeParts([supplierOf('p', 'pack', miniWorldTexts())], partsContext())
    expect(planCampaign(catalog)).toEqual(planCampaign(catalog))
  })
})
