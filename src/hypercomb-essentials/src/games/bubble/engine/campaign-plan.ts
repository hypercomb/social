// games/bubble/engine/campaign-plan.ts
//
// THE CAMPAIGN PLAN AND ITS DRAW. A plan is plain data the parts framework
// composes: worlds in play order, each with its section layout, its fixed
// rounds, its two tiers and its prizes. layOutCampaign turns a plan, a seed
// and a lap into the run's rounds, one section a world. It is pure: every
// draw has its own seeded stream, and every list it walks is sorted by
// signature first, so the run depends only on the SET of rows that are on.

import type { BossKind, EnemyKind, MazeDefinition, RoundDefinition, WorldId } from '../rounds/round-format.js'
import { specialKindOf } from '../rounds/round-format.js'
import {
  DRAW_STREAMS, HOLD_CURVE, HOLD_MIDDLE, HOLD_OPENING, HUSHBELL_ROUND_WEIGHTS, HUSHBELL_ROUNDS,
  INTERMITTENT_BOSS_SHARE, PLAN_STREAM, SHOP_OFFERS_MAX, TASK_SHARE,
} from './constants.js'
import { mixSeed, Random } from './random.js'
import { taskFits } from './task-fit.js'
import type {
  BossClass, KeepsakeKind, LadderRow, PassiveKind, PlannedItem, PlannedOffer, SectionLayout, SlotTier, TaskReward, TaskWord,
} from './types.js'

export interface PlannedRound {
  readonly sig: string
  readonly definition: RoundDefinition
}
export interface PlannedBoss {
  readonly sig: string
  readonly room: RoundDefinition
  readonly class: BossClass
  readonly health: number | null
  /** The world index it closes, or -1 when no boss mark places it. */
  readonly closes: number
}
export interface PlannedTask {
  readonly sig: string
  readonly id: string
  readonly word: TaskWord
  readonly count: number
  readonly seconds: number
  readonly pest: EnemyKind | null
  readonly reward: TaskReward
  /** A world row id, or 'any'. */
  readonly world: string
  readonly tier: SlotTier | 'any'
}
export interface PlannedWorld {
  readonly id: string
  readonly name: string
  readonly look: WorldId
  readonly layout: SectionLayout
  readonly fixed: Readonly<Record<number, PlannedRound>>
  /** Sorted by sig. */
  readonly easy: readonly PlannedRound[]
  readonly hard: readonly PlannedRound[]
  readonly bonus: readonly PlannedRound[]
  readonly gem: PlannedRound | null
  readonly boss: PlannedBoss | null
  readonly maze: MazeDefinition | null
  readonly keepsakes: readonly [KeepsakeKind, KeepsakeKind, KeepsakeKind] | null
  readonly keepsakeNames: readonly [string, string, string] | null
  readonly ladder: LadderRow | null
  readonly offers: readonly PlannedOffer[]
  readonly tasks: readonly PlannedTask[]
}
export interface CampaignPlan {
  readonly worlds: readonly PlannedWorld[]
  /** Every on intermittent boss row, sorted by sig. */
  readonly roaming: readonly PlannedBoss[]
  /** Every on item row, sorted by sig (the tooltip and the options panel read these). */
  readonly items: readonly PlannedItem[]
}
/** A passive the plan dealt to a round. */
export interface PlannedPassive {
  readonly kind: PassiveKind
  readonly item: PlannedItem
  readonly rounds: number
}
export interface LaidRound {
  readonly definition: RoundDefinition
  readonly sig: string
  /** The section's index in plan.worlds. */
  readonly world: number
  /** 1 to the layout's slots. */
  readonly slot: number
  readonly tier: SlotTier | 'fixed'
  readonly task: PlannedTask | null
  /** The wandering boss met at the top of this round's climb. */
  readonly wander: PlannedBoss | null
  /** The bonus room after this round. */
  readonly bonus: PlannedRound | null
  /** An index into the world's keepsake set, or -1. */
  readonly keepsake: number
  /** The world's shop: only on its last round. */
  readonly shop: readonly PlannedOffer[]
  /** How many times longer a pest trapped here sleeps (trapHoldAt). */
  readonly trapHold: number
  readonly passive: PlannedPassive | null
  readonly compass: PlannedItem | null
  readonly reed: PlannedItem | null
}

/** One slot a section lays out, and where its round comes from. */
interface SectionSlot {
  readonly slot: number
  readonly tier: SlotTier | 'fixed'
}

const bySig = <T extends { readonly sig: string }>(rows: readonly T[]): T[] =>
  [...rows].sort((a, b) => (a.sig < b.sig ? -1 : a.sig > b.sig ? 1 : 0))

const ascending = (slots: readonly number[]): number[] => [...slots].sort((a, b) => a - b)

/** The slots a world lays out, in slot order: a fixed slot only when the
 *  world has its round, a tier slot whenever the tier lists it. */
function sectionSlots(world: PlannedWorld): SectionSlot[] {
  const slots: SectionSlot[] = []
  const layout = world.layout
  for (let slot = 1; slot <= layout.slots; slot++) {
    if (layout.fixed.includes(slot)) {
      if (world.fixed[slot]) slots.push({ slot, tier: 'fixed' })
    } else if (layout.easy.includes(slot)) {
      slots.push({ slot, tier: 'easy' })
    } else if (layout.hard.includes(slot)) {
      slots.push({ slot, tier: 'hard' })
    }
  }
  return slots
}

/** A plan's draw stream for one section and one deal. */
function planRandom(seed: number, lap: number, world: number, stream: number): Random {
  return new Random(mixSeed(seed, PLAN_STREAM, lap, world, stream))
}

/** Fisher–Yates on a copy, walking random.integer. */
function shuffled<T>(items: readonly T[], random: Random): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = random.integer(0, i)
    const held = copy[i]
    copy[i] = copy[j]
    copy[j] = held
  }
  return copy
}

/** A tier's rounds for `count` slots: a shuffle dealt in order, then a fresh
 *  shuffle for the rest, whose first is never the last one dealt when the
 *  tier has two or more. */
function dealTier(candidates: readonly PlannedRound[], count: number, random: Random): PlannedRound[] {
  const dealt: PlannedRound[] = []
  if (!candidates.length) return dealt
  while (dealt.length < count) {
    const deck = shuffled(candidates, random)
    const last = dealt[dealt.length - 1]
    if (last && deck.length >= 2 && deck[0] === last) {
      deck[0] = deck[1]
      deck[1] = last
    }
    for (const round of deck) {
      if (dealt.length >= count) break
      dealt.push(round)
    }
  }
  return dealt
}

/** A laid round's default trap hold, by its section's place in the run.
 *  Within HOLD_CURVE: its first entry before the section's first tall slot,
 *  its second from that slot on. Past it: HOLD_OPENING at slot 1, else 1. */
export function trapHoldAt(worldIndex: number, slot: number, layout: SectionLayout): number {
  const firstTall = layout.tall.length ? Math.min(...layout.tall) : layout.slots + 1
  const curve = HOLD_CURVE[worldIndex]
  if (curve) return slot < firstTall ? curve[0] : curve[1]
  return slot === 1 ? HOLD_OPENING : 1
}

/** The boss a wandering slot meets in world `index`, given the last pick.
 *  The share is always drawn, so the stream never depends on the candidates. */
function wanderPick(
  plan: CampaignPlan, seed: number, lap: number, index: number, previous: BossKind | null,
): PlannedBoss | null {
  const world = plan.worlds[index]
  if (world.layout.wander === null) return null
  const random = planRandom(seed, lap, index, DRAW_STREAMS.roaming)
  const hit = random.chance(INTERMITTENT_BOSS_SHARE)
  const candidates = bySig(plan.roaming).filter(boss =>
    (boss.closes >= 0 ? boss.closes <= index : index >= 1)
    && boss.sig !== world.boss?.sig
    && bossKindOf(boss) !== previous)
  if (!hit || !candidates.length) return null
  return candidates[random.integer(0, candidates.length - 1)]
}

const bossKindOf = (boss: PlannedBoss): BossKind => boss.room.bossKind ?? 'wax-moth'

/** The last wandering boss of every lap before `lap`, carried into it. */
function wanderBefore(plan: CampaignPlan, seed: number, lap: number): BossKind | null {
  let previous: BossKind | null = null
  for (let earlier = 1; earlier < lap; earlier++) {
    for (let index = 0; index < plan.worlds.length; index++) {
      const pick = wanderPick(plan, seed, earlier, index, previous)
      if (pick) previous = bossKindOf(pick)
    }
  }
  return previous
}

/** Shop offers for a world's exit: a shuffle dealt up to SHOP_OFFERS_MAX, then by price and item id. */
function dealOffers(offers: readonly PlannedOffer[], random: Random): PlannedOffer[] {
  return shuffled(offers, random)
    .slice(0, SHOP_OFFERS_MAX)
    .sort((a, b) => a.price - b.price || (a.item.id < b.item.id ? -1 : a.item.id > b.item.id ? 1 : 0))
}

/** Rounds a dealt hushbell lasts: HUSHBELL_ROUNDS by HUSHBELL_ROUND_WEIGHTS. */
function hushbellRounds(random: Random): number {
  const total = HUSHBELL_ROUND_WEIGHTS.reduce((sum, weight) => sum + weight, 0)
  const roll = random.next() * total
  let reached = 0
  for (let i = 0; i < HUSHBELL_ROUNDS.length; i++) {
    reached += HUSHBELL_ROUND_WEIGHTS[i]
    if (roll < reached) return HUSHBELL_ROUNDS[i]
  }
  return HUSHBELL_ROUNDS[HUSHBELL_ROUNDS.length - 1]
}

/** A laid round still being built: its deals come after the section's draws. */
type Building = { -readonly [K in keyof LaidRound]: LaidRound[K] }

/** One section's rounds, with every draw but the deals. */
function laySection(
  plan: CampaignPlan, seed: number, lap: number, index: number, wander: PlannedBoss | null,
): Building[] {
  const world = plan.worlds[index]
  const layout = world.layout
  const slots = sectionSlots(world)
  const pool = planRandom(seed, lap, index, DRAW_STREAMS.pool)
  const easy = dealTier(bySig(world.easy), slots.filter(slot => slot.tier === 'easy').length, pool)
  const hard = dealTier(bySig(world.hard), slots.filter(slot => slot.tier === 'hard').length, pool)
  const bonusRooms = bySig(world.bonus)
  const bonusRandom = planRandom(seed, lap, index, DRAW_STREAMS.bonus)
  const bonus = bonusRooms.length ? bonusRooms[bonusRandom.integer(0, bonusRooms.length - 1)] : null
  let easyAt = 0
  let hardAt = 0
  const laid: Building[] = []
  for (const { slot, tier } of slots) {
    const round = tier === 'fixed' ? world.fixed[slot] : tier === 'easy' ? easy[easyAt++] : hard[hardAt++]
    if (!round) continue
    laid.push({
      definition: round.definition,
      sig: round.sig,
      world: index,
      slot,
      tier,
      task: null,
      wander: slot === layout.wander ? wander : null,
      bonus: slot === layout.bonus ? bonus : null,
      keepsake: world.keepsakes && layout.keepsakes ? layout.keepsakes.indexOf(slot) : -1,
      shop: [],
      trapHold: trapHoldAt(index, slot, layout),
      passive: null,
      compass: null,
      reed: null,
    })
  }
  dealTasks(world, laid, planRandom(seed, lap, index, DRAW_STREAMS.tasks))
  const last = laid[laid.length - 1]
  const offers = dealOffers(world.offers, planRandom(seed, lap, index, DRAW_STREAMS.shop))
  if (last) last.shop = offers
  return laid
}

/** Tasks on the layout's task slots: the share is always drawn; never on a
 *  fixed or keepsake slot; only a task whose world, tier and fit allow it. */
function dealTasks(world: PlannedWorld, laid: Building[], random: Random): void {
  const tasks = bySig(world.tasks)
  for (const slot of world.layout.tasks) {
    const hit = random.chance(TASK_SHARE)
    const round = laid.find(candidate => candidate.slot === slot)
    if (!hit || !round || round.tier === 'fixed' || round.keepsake >= 0) continue
    const tier = round.tier
    const candidates = tasks.filter(task =>
      (task.world === 'any' || task.world === world.id)
      && (task.tier === 'any' || task.tier === tier)
      && taskFits(task, round.definition))
    if (candidates.length) round.task = candidates[random.integer(0, candidates.length - 1)]
  }
}

const isStingerRound = (round: Building): boolean =>
  round.definition.kind === 'normal' && specialKindOf(round.definition.special) === 'stinger'

/** The deals, each on its own stream, after the section's draws: a section
 *  with nothing eligible deals nothing and draws nothing. */
function dealPrizes(plan: CampaignPlan, seed: number, lap: number, index: number, laid: Building[]): void {
  const layout = plan.worlds[index].layout
  const bell = plan.items.find(item => item.effect === 'hushbell') ?? null
  if (bell) {
    const drawn = ascending([...layout.easy, ...layout.hard])
    const slots = drawn.filter(slot => trapHoldAt(index, slot, layout) <= HOLD_MIDDLE && laid.some(round => round.slot === slot))
    if (slots.length) {
      const random = planRandom(seed, lap, index, DRAW_STREAMS.hushbell)
      const slot = random.pick(slots)
      const rounds = hushbellRounds(random)
      const round = laid.find(candidate => candidate.slot === slot)
      if (round) round.passive = { kind: 'hushbell', item: bell, rounds }
    }
  }
  const compass = plan.items.find(item => item.effect === 'waggle-compass') ?? null
  if (compass) {
    const rounds = laid.filter(isStingerRound)
    if (rounds.length) {
      const random = planRandom(seed, lap, index, DRAW_STREAMS.compass)
      random.pick(rounds).compass = compass
    }
  }
  const reed = plan.items.find(item => item.effect === 'reed-pipe') ?? null
  if (reed) {
    // Two halves either side of the section's middle slot, never its first
    // or last: 2–9 and 11–19 on a 20-slot section, whatever its tall slots.
    const middle = Math.ceil(layout.slots / 2)
    const random = planRandom(seed, lap, index, DRAW_STREAMS.reed)
    const halves = [
      laid.filter(round => round.slot > 1 && round.slot < middle),
      laid.filter(round => round.slot > middle && round.slot < layout.slots),
    ]
    for (const half of halves) {
      const rounds = half.filter(round => round.definition.kind === 'normal')
      if (rounds.length) random.pick(rounds).reed = reed
    }
  }
}

/** The whole run for one lap: every world's section in plan order. Pure. */
export function layOutCampaign(plan: CampaignPlan, seed: number, lap: number): readonly LaidRound[] {
  let previous = wanderBefore(plan, seed, lap)
  const run: LaidRound[] = []
  for (let index = 0; index < plan.worlds.length; index++) {
    const wander = wanderPick(plan, seed, lap, index, previous)
    if (wander) previous = bossKindOf(wander)
    const laid = laySection(plan, seed, lap, index, wander)
    dealPrizes(plan, seed, lap, index, laid)
    run.push(...laid)
  }
  return run
}

/** How many rounds one lap of the plan lays out. */
export function runLength(plan: CampaignPlan): number {
  let length = 0
  for (const world of plan.worlds) {
    for (const { slot, tier } of sectionSlots(world)) {
      if (tier !== 'fixed' || world.fixed[slot]) length++
    }
  }
  return length
}
