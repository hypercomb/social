// games/bubble/parts/built-in.ts
//
// THE BUILT-IN ROWS: the standard section, the eight world rows and their
// order marks, and the item rows whose names and words the tooltip, the
// options panel and the look all show. No rounds: with every pack off no
// world is complete, and the game plays its flat campaign.

import { POWER_UP_WEIGHTS } from '../engine/constants.js'
import type { SectionLayout } from '../engine/types.js'
import { WORLDS } from '../rounds/worlds.js'
import { canonicalPartText, type ItemRow, type WorldRow } from './parts-format.js'
import type { SupplierContext } from './parts-key.js'

/** The default section: twenty slots, with the climbs at 10 and 20. */
export const STANDARD_SECTION: SectionLayout = Object.freeze({
  id: 'standard',
  name: 'A world of twenty rounds',
  slots: 20,
  fixed: Object.freeze([1, 5, 10, 15, 20]),
  tall: Object.freeze([10, 20]),
  easy: Object.freeze([2, 3, 4, 6, 7, 8, 9]),
  hard: Object.freeze([11, 12, 13, 14, 16, 17, 18, 19]),
  gate: 5,
  challenge: 15,
  wander: 10,
  bonus: 10,
  keepsakes: Object.freeze([3, 8, 13]) as unknown as readonly [number, number, number],
  tasks: Object.freeze([2, 4, 6, 7, 9, 11, 12, 14, 16, 17, 18, 19]),
})

/** The eight worlds, in play order: ids and looks are the world words. */
export const BUILT_IN_WORLDS: readonly WorldRow[] = Object.freeze(WORLDS.map(world => Object.freeze({
  id: world.id, name: world.name, look: world.id, section: STANDARD_SECTION.id,
})))

/** An item row whose effect and look are its id. */
const item = (id: ItemRow['effect'], name: string, does: string, weight = 0): ItemRow => Object.freeze({ id, name, does, effect: id, look: id, weight })

/** Every item the game knows, with the words every screen shows. A drawn
 *  power-up weighs what POWER_UP_WEIGHTS says, so the plan's draw is the
 *  flat game's. */
export const BUILT_IN_ITEMS: readonly ItemRow[] = Object.freeze([
  item('high-jump', 'High jump', 'hold jump to rise higher'),
  item('nectar', 'Nectar', 'walk faster', POWER_UP_WEIGHTS.nectar),
  item('shoe', 'Shoe', 'Shift runs', POWER_UP_WEIGHTS.shoe),
  item('wings', 'Wings', 'hold jump in the air to spend one tank of flight', POWER_UP_WEIGHTS.wings),
  item('umbrella', 'Umbrella', 'hold jump while falling to glide', POWER_UP_WEIGHTS.umbrella),
  item('clover', 'Clover', 'bubbles go farther', POWER_UP_WEIGHTS.clover),
  item('mint', 'Mint', 'blow quicker', POWER_UP_WEIGHTS.mint),
  item('thistle', 'Thistle', 'three bubbles in a fan', POWER_UP_WEIGHTS.thistle),
  item('rose', 'Rose', 'treats drift to you', POWER_UP_WEIGHTS.rose),
  item('wax-shield', 'Wax shield', 'pests bounce off you for a while', POWER_UP_WEIGHTS['wax-shield']),
  item('thunder-flower', 'Thunder flower', 'a ring of sparks beats nearby pests', POWER_UP_WEIGHTS['thunder-flower']),
  item('dandelion', 'Dandelion', 'floats you a few rounds ahead', POWER_UP_WEIGHTS.dandelion),
  item('swarm-call', 'Swarm call', 'a swarm of bees sweeps the pests away', POWER_UP_WEIGHTS['swarm-call']),
  item('pollen-burst', 'Pollen burst', 'pollen shots fly out every way at once', POWER_UP_WEIGHTS['pollen-burst']),
  item('extra-bee', 'Extra bee', 'one more life'),
  item('keepsake-hint', 'Keepsake map', 'shows where the next world\'s keepsakes grow'),
  item('hushbell', 'Hushbell', 'Trapped pests sleep far longer'),
  item('waggle-compass', 'Waggle compass', 'Stinger bubbles you pop fire at pests up, down, left, right'),
  item('reed-pipe', 'Reed pipe', 'Lets your bubbles fly Medium or Long; switch as you play'),
])

/** The built-in rows as text: the section, the worlds and their order
 *  marks (1 to 8, by WORLDS), and the items. */
export async function builtInTexts(context: SupplierContext): Promise<readonly string[]> {
  const worlds = BUILT_IN_WORLDS.map(world => canonicalPartText('world', world))
  const sigs = await Promise.all(worlds.map(text => context.sign(text)))
  const marks = BUILT_IN_WORLDS.map((world, index) => canonicalPartText('place', {
    part: sigs[index], world: world.id, at: { kind: 'order', order: index + 1 },
  }))
  return [
    canonicalPartText('section', STANDARD_SECTION),
    ...worlds,
    ...marks,
    ...BUILT_IN_ITEMS.map(row => canonicalPartText('item', row)),
  ]
}
