// games/bubble/parts/plan.ts
//
// THE PLAN FROM THE CATALOG: precedence by id, places, the hive's rounds in
// the pools, which worlds are complete, and each world's prizes, ending in a
// frozen CampaignPlan (or null when no world is complete). Pure: the plan
// depends only on the SET of rows, never on the order a supplier gave them
// in, except the hive's own tile order, which splits its rounds between the
// two pools.

import type { CampaignPlan, PlannedBoss, PlannedRound, PlannedTask, PlannedWorld } from '../engine/campaign-plan.js'
import { POWER_UP_KINDS } from '../engine/constants.js'
import type {
  ItemEffect, KeepsakeKind, KeepsakeSetRow, LadderRow, PlannedItem, PlannedOffer, SectionLayout, SlotTier, TaskReward,
} from '../engine/types.js'
import { DEALT_POWER_UPS, PASSIVE_KINDS, SHOP_EFFECTS } from '../engine/types.js'
import { ROUND_ROWS, type MazeDefinition, type RoundDefinition } from '../rounds/round-format.js'
import type { PartOrigin, PartsCatalog } from './compose.js'
import type { BossRow, OfferRow, PartKind, PartRow, PlaceAt, PlaceMark, TaskRow, WorldRow } from './parts-format.js'

/** What a composition plans: the run (null: the flat campaign), every on item
 *  row (present even without a plan), and the notes on what was left out. */
export interface PlannedCampaign {
  readonly plan: CampaignPlan | null
  readonly items: readonly PlannedItem[]
  readonly notes: readonly string[]
}

type Entry = PartsCatalog['rows'][number]
type Row<K extends PartKind> = PartRow<K>

/** Where ids collide: for rounds and boss rooms the hive's own edit wins;
 *  for every other row a pack's wins over the game's. */
const RANKS: Readonly<Record<'rounds' | 'rows', Readonly<Record<PartOrigin['standing'], number>>>> = Object.freeze({
  rounds: Object.freeze({ hive: 2, pack: 1, 'built-in': 0 }),
  rows: Object.freeze({ pack: 2, hive: 1, 'built-in': 0 }),
})

const bySig = <T extends { readonly sig: string }>(a: T, b: T): number => (a.sig < b.sig ? -1 : a.sig > b.sig ? 1 : 0)
const sortedBySig = <T extends { readonly sig: string }>(rows: readonly T[]): T[] => [...rows].sort(bySig)
const isTall = (definition: RoundDefinition): boolean => definition.map.length > ROUND_ROWS
const ofKind = <K extends PartKind>(row: PartRow, kind: K): row is Row<K> => row.kind === kind

function atText(at: PlaceAt): string {
  switch (at.kind) {
    case 'slot': return `slot ${at.slot}`
    case 'tier': return `${at.tier} pool`
    case 'order': return `order ${at.order}`
    case 'bonus':
    case 'gem':
    case 'boss':
    case 'maze':
    case 'keepsakes':
    case 'ladder':
      return at.kind
    default: {
      const unhandled: never = at
      return String(unhandled)
    }
  }
}

/** What a mark may point at, by where it puts it. */
function fits(at: PlaceAt, row: PartRow, world: string): boolean {
  switch (at.kind) {
    case 'slot':
    case 'tier':
      return ofKind(row, 'round') && row.value.kind === 'normal'
    case 'bonus': return ofKind(row, 'round') && row.value.kind === 'bonus'
    case 'gem': return ofKind(row, 'round') && row.value.kind === 'gem'
    case 'boss': return row.kind === 'boss'
    case 'maze': return row.kind === 'maze'
    case 'order': return ofKind(row, 'world') && row.value.id === world
    case 'keepsakes': return row.kind === 'keepsakes'
    case 'ladder': return row.kind === 'ladder'
    default: {
      const unhandled: never = at
      return Boolean(unhandled)
    }
  }
}

/** A mark that resolved: its own sig, and the row it names. */
interface Placed {
  readonly sig: string
  readonly mark: PlaceMark
  readonly target: PartRow
}

/** The lowest-sig mark's target among these, or null. */
const lowest = (marks: readonly Placed[]): Placed | null => (marks.length ? sortedBySig(marks)[0] : null)

/** Notes said once each, in the order first said. */
class Notes {
  readonly #said = new Set<string>()
  say(note: string): void { this.#said.add(note) }
  get all(): string[] { return [...this.#said] }
}

/** The rows that win their id, and where the losers' marks now point. */
function precedence(catalog: PartsCatalog, notes: Notes): { winners: Map<string, Entry>; redirect: Map<string, string> } {
  const winners = new Map<string, Entry>()
  const redirect = new Map<string, string>()
  const groups = new Map<string, Entry[]>()
  for (const entry of catalog.rows) {
    if (!entry.row.id) { winners.set(entry.row.sig, entry); continue }
    const key = `${entry.row.kind}\n${entry.row.id}`
    groups.set(key, [...(groups.get(key) ?? []), entry])
  }
  for (const group of groups.values()) {
    const kind = group[0].row.kind
    const ranks = kind === 'round' || kind === 'boss' ? RANKS.rounds : RANKS.rows
    const rank = (entry: Entry): number => Math.max(...entry.from.map(origin => ranks[origin.standing]))
    const top = Math.max(...group.map(rank))
    const best = group.filter(entry => rank(entry) === top).sort((a, b) => bySig(a.row, b.row))
    const winner = best[0]
    winners.set(winner.row.sig, winner)
    if (best.length > 1 && best.some(entry => entry.from.some(origin => origin.standing === 'pack'))) {
      notes.say(`${kind} ${winner.row.id}: ${best.length} packs give it; the one with the lowest signature is used`)
    }
    for (const entry of group) if (entry !== winner) redirect.set(entry.row.sig, winner.row.sig)
  }
  return { winners, redirect }
}

/** Every resolved mark, by world id; a mark that names nothing here, or a
 *  part that cannot go where it says, is noted and dropped. */
function placeMarks(winners: Map<string, Entry>, redirect: Map<string, string>, nameOf: (world: string) => string, notes: Notes): Map<string, Placed[]> {
  const byWorld = new Map<string, Placed[]>()
  for (const { row } of winners.values()) {
    if (!ofKind(row, 'place')) continue
    const mark = row.value
    const part = redirect.get(mark.part) ?? mark.part
    const target = winners.get(part)?.row
    if (!target) { notes.say(`${nameOf(mark.world)}: a ${atText(mark.at)} mark names a part that is not here`); continue }
    if (!fits(mark.at, target, mark.world)) {
      notes.say(`${nameOf(mark.world)}: ${target.id || target.kind} cannot go in the ${atText(mark.at)}`)
      continue
    }
    byWorld.set(mark.world, [...(byWorld.get(mark.world) ?? []), { sig: row.sig, mark: { ...mark, part }, target }])
  }
  return byWorld
}

/** A round's planned form. */
const planned = (row: Row<'round'>): PlannedRound => Object.freeze({ sig: row.sig, definition: row.value })

/** The rounds the hive holds that no mark names, in tile order. */
function looseHiveRounds(winners: Map<string, Entry>, marked: ReadonlySet<string>): Row<'round'>[] {
  const hiveIndex = (entry: Entry): number => Math.min(...entry.from.filter(origin => origin.standing === 'hive').map(origin => origin.index))
  return [...winners.values()]
    .filter(entry => entry.row.kind === 'round' && !marked.has(entry.row.sig) && entry.from.some(origin => origin.standing === 'hive'))
    .sort((a, b) => hiveIndex(a) - hiveIndex(b) || bySig(a.row, b.row))
    .map(entry => entry.row as Row<'round'>)
}

/** Every on item by id, in signature order. Items, offers and tasks are each
 *  read once for the whole plan, so a note is said once. */
function itemRows(winners: Map<string, Entry>): Map<string, PlannedItem> {
  const items = new Map<string, PlannedItem>()
  const rows = sortedBySig([...winners.values()].map(entry => entry.row).filter((row): row is Row<'item'> => row.kind === 'item'))
  for (const row of rows) items.set(row.value.id, Object.freeze({ ...row.value }))
  return items
}

const isPassive = (effect: ItemEffect): boolean => (PASSIVE_KINDS as readonly string[]).includes(effect)
const offerName = (row: OfferRow): string => `offer ${row.item}${row.world === 'any' ? '' : ` in ${row.world}`}`

function plannedOffers(winners: Map<string, Entry>, items: Map<string, PlannedItem>, notes: Notes): { sig: string; world: string; offer: PlannedOffer }[] {
  const offers: { sig: string; world: string; offer: PlannedOffer }[] = []
  const rows = sortedBySig([...winners.values()].map(entry => entry.row).filter((row): row is Row<'offer'> => row.kind === 'offer'))
  for (const row of rows) {
    const item = items.get(row.value.item)
    const name = offerName(row.value)
    if (!item) { notes.say(`${name} left out: there is no item ${row.value.item}`); continue }
    if (isPassive(item.effect)) { notes.say(`${name} left out: a passive item is never sold`); continue }
    if (isDealtPower(item.effect)) { notes.say(`${name} left out: a dealt item is never sold`); continue }
    if (!SHOP_EFFECTS.includes(item.effect)) { notes.say(`${name} left out: ${item.name} is never sold`); continue }
    offers.push({ sig: row.sig, world: row.value.world, offer: Object.freeze({ item, price: row.value.price }) })
  }
  return offers
}

/** Is this effect a power-up the plan deals (membership, so a new dealt kind needs no change here)? */
const isDealtPower = (effect: ItemEffect): boolean => (DEALT_POWER_UPS as readonly string[]).includes(effect)

function rewardOf(task: TaskRow, items: Map<string, PlannedItem>, notes: Notes): TaskReward | null {
  const reward = task.reward
  if (reward.kind === 'points') return Object.freeze({ kind: 'points', look: reward.look, value: reward.value })
  const item = items.get(reward.item)
  if (!item) { notes.say(`${task.id} left out: its reward names no item ${reward.item}`); return null }
  if (isDealtPower(item.effect)) { notes.say(`${task.id}: ${reward.item} is dealt by the plan, never a task reward`); return null }
  const effect = POWER_UP_KINDS.find(kind => kind === item.effect)
  if (!effect || effect === 'dandelion') { notes.say(`${task.id} left out: ${item.name} is not a power-up a reward can grow`); return null }
  return Object.freeze({ kind: 'item', item: item.id, effect })
}

function plannedTasks(winners: Map<string, Entry>, items: Map<string, PlannedItem>, notes: Notes): PlannedTask[] {
  const tasks: PlannedTask[] = []
  const rows = sortedBySig([...winners.values()].map(entry => entry.row).filter((row): row is Row<'task'> => row.kind === 'task'))
  for (const row of rows) {
    const task = row.value
    const reward = rewardOf(task, items, notes)
    if (!reward) continue
    tasks.push(Object.freeze({
      sig: row.sig, id: task.id, word: task.word,
      count: task.count ?? 0,
      // An untimed word never runs out.
      seconds: task.seconds ?? Infinity,
      pest: task.pest, reward, world: task.world, tier: task.tier,
    }))
  }
  return tasks
}

/** One world as the run plays it, or the reasons it is left out. */
interface WorldDraft {
  readonly row: Row<'world'>
  readonly order: number
  readonly build: (index: number) => PlannedWorld
}

function draftWorld(
  row: Row<'world'>, marks: readonly Placed[], sections: Map<string, Row<'section'>>,
  hive: readonly Row<'round'>[], offers: ReturnType<typeof plannedOffers>, tasks: readonly PlannedTask[], notes: Notes,
): { draft: WorldDraft | null; joined: number } {
  const world: WorldRow = row.value
  const name = world.name
  const at = (kind: PlaceAt['kind']): Placed[] => marks.filter(placed => placed.mark.at.kind === kind)
  const reasons: string[] = []
  const order = lowest(at('order'))
  if (!order) reasons.push('it has no place in the run')
  const section = sections.get(world.section)
  if (!section) reasons.push(`its section ${world.section} is not here`)
  if (!section || !order) {
    notes.say(`${name} left out: ${reasons.join('; ')}`)
    return { draft: null, joined: 0 }
  }
  const layout: SectionLayout = section.value

  // Fixed slots: the right height, then the lowest part-sig a slot.
  const bySlot = new Map<number, Placed[]>()
  for (const placed of at('slot')) {
    const slot = (placed.mark.at as { readonly slot: number }).slot
    const round = placed.target as Row<'round'>
    if (!layout.fixed.includes(slot)) { notes.say(`${name}: slot ${slot} is not a fixed slot, so ${round.id} is left out`); continue }
    const tall = layout.tall.includes(slot)
    if (tall && (!isTall(round.value) || !round.value.goal)) { notes.say(`${name}: ${round.id} cannot play slot ${slot}, which needs a tall goal climb`); continue }
    if (!tall && isTall(round.value)) { notes.say(`${name}: ${round.id} cannot play slot ${slot}, which needs a one-screen round`); continue }
    bySlot.set(slot, [...(bySlot.get(slot) ?? []), placed])
  }
  const fixed: Record<number, PlannedRound> = {}
  for (const [slot, placedHere] of bySlot) {
    const parts = [...placedHere].sort((a, b) => (a.mark.part < b.mark.part ? -1 : a.mark.part > b.mark.part ? 1 : 0))
    const winner = parts[0].target as Row<'round'>
    fixed[slot] = planned(winner)
    if (new Set(parts.map(part => part.mark.part)).size > 1) notes.say(`${name}: slot ${slot} has more than one round; ${winner.id} plays`)
  }
  const fixedSigs = new Set(Object.values(fixed).map(round => round.sig))

  // The pools: every marked one-screen round not on a fixed slot, then the hive's own.
  const pools: Record<SlotTier, Map<string, PlannedRound>> = { easy: new Map(), hard: new Map() }
  for (const placed of at('tier')) {
    const tier = (placed.mark.at as { readonly tier: SlotTier }).tier
    const round = placed.target as Row<'round'>
    if (isTall(round.value)) { notes.say(`${name}: ${round.id} cannot join the ${tier} pool, which takes one-screen rounds`); continue }
    if (!fixedSigs.has(round.sig)) pools[tier].set(round.sig, planned(round))
  }
  const bonus = new Map<string, PlannedRound>()
  for (const placed of at('bonus')) bonus.set(placed.target.sig, planned(placed.target as Row<'round'>))
  const homeHive = hive.filter(round => round.value.world === world.id)
  const normal = homeHive.filter(round => round.value.kind === 'normal' && !isTall(round.value))
  const easyShare = Math.ceil(normal.length / 2)
  normal.forEach((round, index) => pools[index < easyShare ? 'easy' : 'hard'].set(round.sig, planned(round)))
  for (const round of homeHive) {
    if (round.value.kind === 'bonus') bonus.set(round.sig, planned(round))
    else if (round.value.kind === 'normal' && isTall(round.value)) notes.say(`${round.id}: a tall hive round joins no pool`)
  }
  const joined = normal.length + homeHive.filter(round => round.value.kind === 'bonus').length

  for (const slot of layout.fixed) if (!fixed[slot]) reasons.push(`slot ${slot} has no round`)
  for (const tier of ['easy', 'hard'] as const) {
    if (layout[tier].length && !pools[tier].size) reasons.push(`its ${tier} pool has no round`)
  }
  if (reasons.length) {
    notes.say(`${name} left out: ${reasons.join('; ')}`)
    return { draft: null, joined }
  }

  const gem = lowest(at('gem'))
  const boss = lowest(at('boss'))
  const maze = lowest(at('maze'))
  const keepsakes = lowest(at('keepsakes'))?.target as Row<'keepsakes'> | undefined
  const ladder = lowest(at('ladder'))?.target as Row<'ladder'> | undefined
  const set: KeepsakeSetRow | null = keepsakes?.value ?? null
  const build = (index: number): PlannedWorld => {
    const bossRow = boss?.target as Row<'boss'> | undefined
    const plannedBoss: PlannedBoss | null = bossRow ? bossOf(bossRow, index) : null
    return Object.freeze({
      id: world.id,
      name: world.name,
      look: world.look,
      layout,
      fixed: Object.freeze(fixed),
      easy: Object.freeze(sortedBySig([...pools.easy.values()])),
      hard: Object.freeze(sortedBySig([...pools.hard.values()])),
      bonus: Object.freeze(sortedBySig([...bonus.values()])),
      gem: gem ? planned(gem.target as Row<'round'>) : null,
      boss: plannedBoss,
      maze: maze ? (maze.target as Row<'maze'>).value as MazeDefinition : null,
      keepsakes: set ? Object.freeze(set.keepsakes.map(entry => entry.look)) as unknown as readonly [KeepsakeKind, KeepsakeKind, KeepsakeKind] : null,
      keepsakeNames: set ? Object.freeze(set.keepsakes.map(entry => entry.name)) as unknown as readonly [string, string, string] : null,
      ladder: ladder ? ladder.value as LadderRow : null,
      offers: Object.freeze(offers.filter(offer => offer.world === 'any' || offer.world === world.id).map(offer => offer.offer)),
      tasks: Object.freeze(tasks.filter(task => task.world === 'any' || task.world === world.id)),
    })
  }
  return { draft: { row, order: (order.mark.at as { readonly order: number }).order, build }, joined }
}

function bossOf(row: Row<'boss'>, closes: number): PlannedBoss {
  const boss: BossRow = row.value
  return Object.freeze({ sig: row.sig, room: boss.room, class: boss.class, health: boss.health, closes })
}

/** The run the catalog makes, every on item, and the notes. */
export function planCampaign(catalog: PartsCatalog): PlannedCampaign {
  const notes = new Notes()
  const { winners, redirect } = precedence(catalog, notes)
  const rows = [...winners.values()].map(entry => entry.row)
  const worldRows = sortedBySig(rows.filter((row): row is Row<'world'> => row.kind === 'world'))
  const nameOf = (world: string): string => worldRows.find(row => row.value.id === world)?.value.name ?? world
  const marks = placeMarks(winners, redirect, nameOf, notes)
  const marked = new Set([...marks.values()].flat().map(placed => placed.target.sig))
  const sections = new Map(rows.filter((row): row is Row<'section'> => row.kind === 'section').map(row => [row.value.id, row]))
  const items = itemRows(winners)
  const offers = plannedOffers(winners, items, notes)
  const tasks = plannedTasks(winners, items, notes)
  const hive = looseHiveRounds(winners, marked)

  // Worlds are read in run order, so their notes read that way too.
  const orderOf = (row: Row<'world'>): number => {
    const placed = lowest((marks.get(row.value.id) ?? []).filter(entry => entry.mark.at.kind === 'order'))
    return placed && placed.mark.at.kind === 'order' ? placed.mark.at.order : Infinity
  }
  let joined = 0
  const drafts: WorldDraft[] = []
  for (const row of [...worldRows].sort((a, b) => orderOf(a) - orderOf(b) || bySig(a, b))) {
    const result = draftWorld(row, marks.get(row.value.id) ?? [], sections, hive, offers, tasks, notes)
    joined += result.joined
    if (result.draft) drafts.push(result.draft)
  }
  if (joined > 0) notes.say(`${joined} of your hive's rounds joined the pools`)
  // Drafts are in run order already: worlds were read by order mark, then signature.
  drafts.forEach((draft, index) => {
    const next = drafts[index + 1]
    if (next && next.order === draft.order) notes.say(`${draft.row.value.name} and ${next.row.value.name} share order ${draft.order}`)
  })
  const worlds = drafts.map((draft, index) => draft.build(index))
  // itemRows keeps them in signature order.
  const planItems = Object.freeze([...items.values()])
  const roaming = sortedBySig(rows.filter((row): row is Row<'boss'> => ofKind(row, 'boss') && row.value.class === 'intermittent'))
    .map(row => bossOf(row, worlds.findIndex(world => world.boss?.sig === row.sig)))
  const plan: CampaignPlan | null = worlds.length
    ? Object.freeze({ worlds: Object.freeze(worlds), roaming: Object.freeze(roaming), items: planItems })
    : null
  return Object.freeze({ plan, items: planItems, notes: Object.freeze(notes.all) })
}
