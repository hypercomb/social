// games/bubble/engine/campaign-plan.spec.ts
//
// The plan's layout of one lap: every slot laid once, the same seed laying
// the same run, and the hushbell, compass and reed deals where they belong.

import { describe, expect, it } from 'vitest'
import type { BossKind, RoundDefinition } from '../rounds/round-format.js'
import { FLOOR_ROW, ROUND_COLUMNS, ROUND_ROWS } from '../rounds/round-format.js'
import type { CampaignPlan, LaidRound, PlannedBoss, PlannedRound, PlannedTask, PlannedWorld } from './campaign-plan.js'
import { layOutCampaign, runLength, trapHoldAt } from './campaign-plan.js'
import { DRAW_STREAMS, HOLD_LONG, HOLD_MIDDLE, HOLD_MOST, PLAN_STREAM, SHOP_OFFERS_MAX, TASK_SHARE } from './constants.js'
import { mixSeed, Random } from './random.js'
import type { ItemEffect, KeepsakeKind, PlannedItem, PlannedOffer, SectionLayout, TreatKind } from './types.js'

const LAYOUT: SectionLayout = {
  id: 'standard', name: 'Standard', slots: 20, fixed: [10, 20], tall: [10],
  easy: [1, 2, 3, 4, 5, 6, 7, 8, 9], hard: [11, 12, 13, 14, 15, 16, 17, 18, 19],
  gate: null, challenge: null, wander: null, bonus: null, keepsakes: null, tasks: [],
}

function round(id: string, special: RoundDefinition['special'] = 'stinger'): PlannedRound {
  return { sig: id, definition: { id, name: id, world: 'orchard', kind: 'normal', map: [], gather: { col: 1, row: 1 }, special } }
}

function item(effect: ItemEffect): PlannedItem {
  return { id: effect, name: effect, does: '', effect, look: effect, weight: 1 }
}

function worldOf(index: number, special: RoundDefinition['special'] = 'stinger', layout: SectionLayout = LAYOUT): PlannedWorld {
  const many = (prefix: string): PlannedRound[] => Array.from({ length: 12 }, (_, i) => round(`${prefix}-${index}-${String(i).padStart(2, '0')}`, special))
  return {
    id: `w${index}`, name: `World ${index}`, look: 'orchard', layout,
    fixed: { 10: round(`tall-${index}`, special), 20: round(`last-${index}`, special) },
    easy: many('easy'), hard: many('hard'), bonus: [], gem: null, boss: null, maze: null,
    keepsakes: null, keepsakeNames: null, ladder: null, offers: [], tasks: [],
  }
}

function planOf(effects: readonly ItemEffect[], special: RoundDefinition['special'] = 'stinger', layout: SectionLayout = LAYOUT): CampaignPlan {
  return { worlds: [worldOf(0, special, layout), worldOf(1, special, layout), worldOf(5, special, layout)], roaming: [], items: effects.map(item) }
}

describe('laying out a lap', () => {
  it('lays every slot once, in order, and as many as runLength says', () => {
    const plan = planOf([])
    const run = layOutCampaign(plan, 7, 1)
    expect(run).toHaveLength(runLength(plan))
    expect(run.filter(laid => laid.world === 0).map(laid => laid.slot)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1))
  })

  it('the same seed lays the same run; another seed another', () => {
    const plan = planOf(['hushbell', 'waggle-compass', 'reed-pipe'])
    const sigs = (seed: number): string[] => layOutCampaign(plan, seed, 1).map(laid => laid.sig)
    expect(sigs(7)).toEqual(sigs(7))
    expect(sigs(7)).not.toEqual(sigs(8))
  })

  it('each round carries its planned trap hold', () => {
    for (const laid of layOutCampaign(planOf([]), 7, 1)) expect(laid.trapHold).toBe(trapHoldAt(laid.world, laid.slot, LAYOUT))
  })
})

describe('the deals', () => {
  it('one hushbell a section, only where the hold is at most HOLD_MIDDLE, on a drawn slot', () => {
    const run = layOutCampaign(planOf(['hushbell']), 7, 1)
    for (const world of [0, 1, 2]) {
      const bells = run.filter(laid => laid.world === world && laid.passive)
      const eligible = run.some(laid => laid.world === world && laid.tier !== 'fixed' && laid.trapHold <= HOLD_MIDDLE)
      expect(bells).toHaveLength(eligible ? 1 : 0)
      for (const laid of bells) {
        expect(laid.trapHold).toBeLessThanOrEqual(HOLD_MIDDLE)
        expect(laid.tier).not.toBe('fixed')
        expect([1, 3, 5]).toContain(laid.passive?.rounds)
      }
    }
  })

  it('one compass a section, on a stinger room; none where no room sends stingers', () => {
    const run = layOutCampaign(planOf(['waggle-compass']), 7, 1)
    for (const world of [0, 1, 2]) expect(run.filter(laid => laid.world === world && laid.compass)).toHaveLength(1)
    expect(layOutCampaign(planOf(['waggle-compass'], 'honey'), 7, 1).some(laid => laid.compass)).toBe(false)
  })

  // The halves are 2-9 and 11-19 whatever the layout's tall slots: none,
  // the standard slot 10, or an earlier one.
  for (const tall of [[10], [], [5]]) {
    it(`two reeds a section, one in slots 2-9 and one in 11-19 (tall: [${tall.join(', ')}])`, () => {
      const run = layOutCampaign(planOf(['reed-pipe'], 'stinger', { ...LAYOUT, tall }), 7, 1)
      for (const world of [0, 1, 2]) {
        const slots = run.filter(laid => laid.world === world && laid.reed).map(laid => laid.slot)
        expect(slots).toHaveLength(2)
        expect(slots[0]).toBeGreaterThanOrEqual(2)
        expect(slots[0]).toBeLessThanOrEqual(9)
        expect(slots[1]).toBeGreaterThanOrEqual(11)
        expect(slots[1]).toBeLessThanOrEqual(19)
      }
    })
  }

  it('a deal draws on its own stream: adding the reed moves no bell and no compass', () => {
    const without = layOutCampaign(planOf(['hushbell', 'waggle-compass']), 7, 1)
    const withReed = layOutCampaign(planOf(['hushbell', 'waggle-compass', 'reed-pipe']), 7, 1)
    const marks = (run: typeof without): string[] => run.map(laid => `${laid.sig}:${laid.passive?.rounds ?? 0}:${laid.compass ? 1 : 0}`)
    expect(marks(withReed)).toEqual(marks(without))
  })
})

/** An 8-world plan of the standard layout, with the three deals. */
const EIGHT: CampaignPlan = {
  worlds: Array.from({ length: 8 }, (_, index) => worldOf(index)),
  roaming: [],
  items: (['hushbell', 'waggle-compass', 'reed-pipe'] as const).map(item),
}

describe('the deals over many seeds', () => {
  it('seeds 1..200 on laps 1 and 2: a bell where the hold allows, one compass, two reeds, each where it belongs', () => {
    for (let seed = 1; seed <= 200; seed++) {
      for (const lap of [1, 2]) {
        const run = layOutCampaign(EIGHT, seed, lap)
        for (let world = 0; world < 8; world++) {
          const section = run.filter(laid => laid.world === world)
          const bells = section.filter(laid => laid.passive)
          expect(bells, `${seed} ${lap} ${world}`).toHaveLength(world === 0 ? 0 : 1)
          for (const laid of bells) {
            expect(laid.trapHold).toBeLessThanOrEqual(HOLD_MIDDLE)
            expect(laid.tier).not.toBe('fixed')
          }
          expect(section.filter(laid => laid.compass)).toHaveLength(1)
          const reeds = section.filter(laid => laid.reed).map(laid => laid.slot)
          expect(reeds).toHaveLength(2)
          expect(reeds[0] >= 2 && reeds[0] <= 9 && reeds[1] >= 11 && reeds[1] <= 19).toBe(true)
        }
      }
    }
  })

  it('2,800 bells last 1, 3 and 5 rounds about 1/2, 1/3 and 1/6 of the time', () => {
    const counts = new Map<number, number>()
    for (let seed = 1; seed <= 200; seed++) {
      for (const lap of [1, 2]) {
        for (const laid of layOutCampaign(EIGHT, seed, lap)) {
          if (laid.passive) counts.set(laid.passive.rounds, (counts.get(laid.passive.rounds) ?? 0) + 1)
        }
      }
    }
    const total = [...counts.values()].reduce((sum, count) => sum + count, 0)
    expect(total).toBe(2800)
    expect(Math.abs((counts.get(1) ?? 0) / total - 1 / 2)).toBeLessThan(0.03)
    expect(Math.abs((counts.get(3) ?? 0) / total - 1 / 3)).toBeLessThan(0.03)
    expect(Math.abs((counts.get(5) ?? 0) / total - 1 / 6)).toBeLessThan(0.03)
  })

  it('the standard first section deals no bell: its holds are all past HOLD_MIDDLE', () => {
    for (let seed = 1; seed <= 50; seed++) expect(layOutCampaign(EIGHT, seed, 1).some(laid => laid.world === 0 && laid.passive)).toBe(false)
  })

  it('an all-fixed section deals nothing and throws nothing', () => {
    const fixedOnly: SectionLayout = { ...LAYOUT, fixed: Array.from({ length: 20 }, (_, i) => i + 1), easy: [], hard: [], tall: [10] }
    const plan: CampaignPlan = { worlds: [worldOf(0), worldOf(1, 'stinger', fixedOnly), worldOf(2)], roaming: [], items: EIGHT.items }
    for (let seed = 1; seed <= 20; seed++) {
      const section = layOutCampaign(plan, seed, 1).filter(laid => laid.world === 1)
      expect(section.map(laid => laid.slot)).toEqual([10, 20])
      expect(section.some(laid => laid.passive)).toBe(false)
      // The two fixed rounds are stinger rooms; a compass may stand there, a bell and a reed may not.
      expect(section.some(laid => laid.reed && laid.slot === 20)).toBe(false)
    }
  })

  it('each deal is drawn on its own stream: with or without the others, each lands where it did', () => {
    const only = (effect: ItemEffect): CampaignPlan => ({ ...EIGHT, items: [item(effect)] })
    for (const seed of [1, 7, 99]) {
      const all = layOutCampaign(EIGHT, seed, 1)
      expect(all.map(laid => laid.passive)).toEqual(layOutCampaign(only('hushbell'), seed, 1).map(laid => laid.passive))
      expect(all.map(laid => laid.compass)).toEqual(layOutCampaign(only('waggle-compass'), seed, 1).map(laid => laid.compass))
      expect(all.map(laid => laid.reed)).toEqual(layOutCampaign(only('reed-pipe'), seed, 1).map(laid => laid.reed))
    }
  })

  it('a half with no normal round deals no reed', () => {
    const world = worldOf(1)
    const easy = world.easy.map(planned => ({ ...planned, definition: { ...planned.definition, kind: 'bonus' as const } }))
    const plan: CampaignPlan = { ...EIGHT, worlds: [worldOf(0), { ...world, easy }, worldOf(2)], items: [item('reed-pipe')] }
    for (let seed = 1; seed <= 20; seed++) {
      const slots = layOutCampaign(plan, seed, 1).filter(laid => laid.world === 1 && laid.reed).map(laid => laid.slot)
      expect(slots).toHaveLength(1)
      expect(slots[0]).toBeGreaterThanOrEqual(11)
    }
  })

  it('trapHoldAt over 8 worlds: ×3 then ×2.5, ×2.5 then ×2, ×2 then ×1, then ×2.5 on slot 1 and ×1 after', () => {
    const holds = Array.from({ length: 8 }, (_, world) => Array.from({ length: 20 }, (_, i) => trapHoldAt(world, i + 1, LAYOUT)))
    const split = (before: number, after: number): number[] => Array.from({ length: 20 }, (_, i) => (i + 1 < 10 ? before : after))
    expect(holds[0]).toEqual(split(HOLD_MOST, HOLD_LONG))
    expect(holds[1]).toEqual(split(HOLD_LONG, HOLD_MIDDLE))
    expect(holds[2]).toEqual(split(HOLD_MIDDLE, 1))
    for (let world = 3; world < 8; world++) expect(holds[world]).toEqual([HOLD_LONG, ...Array.from({ length: 19 }, () => 1)])
    expect([HOLD_MOST, HOLD_LONG, HOLD_MIDDLE]).toEqual([3, 2.5, 2])
  })
})

// The D3§8 foundation rows: tiers, the wanderer, the bonus room, tasks, the shop.
const FULL: SectionLayout = { ...LAYOUT, wander: 10, bonus: 10, keepsakes: [3, 8, 13], tasks: [2, 3, 4, 12, 13, 14] }

function boss(sig: string, kind: BossKind, closes: number): PlannedBoss {
  return { sig, room: { id: sig, name: sig, world: 'orchard', kind: 'boss', map: [], bossKind: kind }, class: 'intermittent', health: null, closes } as unknown as PlannedBoss
}

function task(sig: string): PlannedTask {
  return { sig, id: sig, word: 'bounces', count: 3, seconds: 30, pest: null, reward: { kind: 'points', look: 'cherry' as TreatKind, value: 100 }, world: 'any', tier: 'any' }
}

const offer = (id: string, price: number): PlannedOffer => ({ item: { ...item('clover'), id }, price })

/** A walled room with a floor and one ant: a task's fit reads it. */
const ROOM_MAP: readonly string[] = Array.from({ length: ROUND_ROWS }, (_, row) =>
  Array.from({ length: ROUND_COLUMNS }, (_, col) =>
    (col === 0 || col === ROUND_COLUMNS - 1 || row === FLOOR_ROW ? '#' : row === FLOOR_ROW - 1 && col === 6 ? 'a' : '.')).join(''))

const mapped = (rounds: readonly PlannedRound[]): PlannedRound[] =>
  rounds.map(planned => ({ ...planned, definition: { ...planned.definition, map: [...ROOM_MAP] } }))

function fullWorld(index: number, short = false): PlannedWorld {
  const base = worldOf(index, 'stinger', FULL)
  return {
    ...base,
    easy: mapped(short ? base.easy.slice(0, 3) : base.easy),
    hard: mapped(base.hard),
    fixed: { 10: mapped([base.fixed[10]])[0], 20: mapped([base.fixed[20]])[0] },
    bonus: [round(`bonus-${index}-a`), round(`bonus-${index}-b`), round(`bonus-${index}-c`)],
    boss: index === 2 ? boss('closer-2', 'stag-beetle', 2) : null,
    keepsakes: ['acorn', 'acorn', 'acorn'] as unknown as readonly [KeepsakeKind, KeepsakeKind, KeepsakeKind],
    tasks: [task(`task-${index}-a`), task(`task-${index}-b`)],
    offers: Array.from({ length: 9 }, (_, i) => offer(`offer-${i}`, 100 * ((i * 7) % 5))),
  }
}

const FULL_PLAN: CampaignPlan = {
  worlds: Array.from({ length: 5 }, (_, index) => fullWorld(index)),
  roaming: [boss('closer-2', 'stag-beetle', 2), boss('roam-moth', 'wax-moth', -1), boss('roam-frog', 'bullfrog', -1)],
  items: [],
}

describe('the foundation rows', () => {
  it('the order the rows are given in does not matter: they are sorted by sig', () => {
    const reversed: CampaignPlan = {
      ...FULL_PLAN,
      roaming: [...FULL_PLAN.roaming].reverse(),
      worlds: FULL_PLAN.worlds.map(world => ({
        ...world, easy: [...world.easy].reverse(), hard: [...world.hard].reverse(), bonus: [...world.bonus].reverse(), tasks: [...world.tasks].reverse(),
      })),
    }
    for (const seed of [1, 2, 3]) expect(layOutCampaign(reversed, seed, 1)).toEqual(layOutCampaign(FULL_PLAN, seed, 1))
  })

  it('tiers are dealt in slot order: one pool stream, easy shuffled first, then hard, each to its slots ascending', () => {
    // Easy and hard slots interleaved, so a deal out of slot order, or hard
    // before easy, lays other rounds on them.
    const interleaved: SectionLayout = {
      ...LAYOUT, easy: [1, 3, 5, 7, 9, 12, 14, 16, 18], hard: [2, 4, 6, 8, 11, 13, 15, 17, 19],
    }
    const plan: CampaignPlan = { worlds: [worldOf(0, 'stinger', interleaved), worldOf(1, 'stinger', interleaved)], roaming: [], items: [] }
    const shuffled = (sigs: readonly string[], random: Random): string[] => {
      const copy = [...sigs]
      for (let i = copy.length - 1; i > 0; i--) {
        const j = random.integer(0, i)
        const held = copy[i]
        copy[i] = copy[j]
        copy[j] = held
      }
      return copy
    }
    for (const seed of [1, 7, 42]) {
      for (const lap of [1, 2]) {
        const run = layOutCampaign(plan, seed, lap)
        plan.worlds.forEach((world, index) => {
          const pool = new Random(mixSeed(seed, PLAN_STREAM, lap, index, DRAW_STREAMS.pool))
          const easy = shuffled(world.easy.map(planned => planned.sig).sort(), pool).slice(0, interleaved.easy.length)
          const hard = shuffled(world.hard.map(planned => planned.sig).sort(), pool).slice(0, interleaved.hard.length)
          const laid = run.filter(round => round.world === index)
          expect(laid.filter(round => round.tier === 'easy').map(round => round.slot)).toEqual(interleaved.easy)
          expect(laid.filter(round => round.tier === 'easy').map(round => round.sig), `${seed}:${lap}:${index} easy`).toEqual(easy)
          expect(laid.filter(round => round.tier === 'hard').map(round => round.sig), `${seed}:${lap}:${index} hard`).toEqual(hard)
        })
      }
    }
  })

  it('a short tier reshuffles with no round twice in a row', () => {
    const plan: CampaignPlan = { ...FULL_PLAN, worlds: [fullWorld(0, true), fullWorld(1, true)] }
    for (let seed = 1; seed <= 200; seed++) {
      const easy = layOutCampaign(plan, seed, 1).filter(laid => laid.world === 0 && laid.tier === 'easy').map(laid => laid.sig)
      expect(easy).toHaveLength(9)
      for (let i = 1; i < easy.length; i++) expect(easy[i], `${seed} ${i}`).not.toBe(easy[i - 1])
      expect(new Set(easy.slice(0, 3)).size).toBe(3)
    }
  })

  it('the wanderer: met in about half the worlds that can meet one, over 400 seeds', () => {
    let met = 0
    for (let seed = 1; seed <= 400; seed++) if (layOutCampaign(FULL_PLAN, seed, 1).some(laid => laid.world === 3 && laid.wander)) met++
    expect(Math.abs(met / 400 - 0.5)).toBeLessThan(0.08)
  })

  it('rule a: none in the first world, and a placed boss roams only from its own world on', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const run = layOutCampaign(FULL_PLAN, seed, 1)
      expect(run.some(laid => laid.world === 0 && laid.wander)).toBe(false)
      expect(run.some(laid => laid.world < 2 && laid.wander?.sig === 'closer-2')).toBe(false)
    }
  })

  it('rule b: a world never meets its own closer wandering', () => {
    for (let seed = 1; seed <= 200; seed++) {
      expect(layOutCampaign(FULL_PLAN, seed, 1).some(laid => laid.world === 2 && laid.wander?.sig === 'closer-2')).toBe(false)
    }
  })

  it('rule c: never the same kind twice in a row, across worlds and laps', () => {
    let pairs = 0
    for (let seed = 1; seed <= 200; seed++) {
      const kinds = [1, 2, 3].flatMap(lap => layOutCampaign(FULL_PLAN, seed, lap).flatMap(laid => (laid.wander ? [laid.wander.room.bossKind] : [])))
      for (let i = 1; i < kinds.length; i++) {
        expect(kinds[i]).not.toBe(kinds[i - 1])
        pairs++
      }
    }
    expect(pairs).toBeGreaterThan(200)
  })

  it('the wanderer and the bonus room stand on their slots only, the bonus one of the world\'s own', () => {
    const picked = new Set<string>()
    for (let seed = 1; seed <= 100; seed++) {
      for (const laid of layOutCampaign(FULL_PLAN, seed, 1)) {
        if (laid.slot !== 10) expect([laid.wander, laid.bonus]).toEqual([null, null])
        else {
          expect(laid.bonus?.sig.startsWith(`bonus-${laid.world}-`)).toBe(true)
          picked.add(laid.bonus?.sig.slice(-1) ?? '')
        }
      }
    }
    expect([...picked].sort()).toEqual(['a', 'b', 'c'])
  })

  it('tasks: about TASK_SHARE of the task slots, never on a keepsake or a fixed slot', () => {
    let slots = 0
    let tasks = 0
    for (let seed = 1; seed <= 300; seed++) {
      for (const laid of layOutCampaign(FULL_PLAN, seed, 1)) {
        if (laid.task) {
          expect(laid.keepsake).toBe(-1)
          expect(laid.tier).not.toBe('fixed')
          expect(FULL.tasks).toContain(laid.slot)
        }
        if (FULL.tasks.includes(laid.slot) && laid.keepsake < 0) {
          slots++
          if (laid.task) tasks++
        }
      }
    }
    expect(Math.abs(tasks / slots - TASK_SHARE)).toBeLessThan(0.03)
  })

  it('the shop: at most SHOP_OFFERS_MAX on every world\'s last round, the last world too, by price then id', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const run = layOutCampaign(FULL_PLAN, seed, 1)
      const lastWorld = FULL_PLAN.worlds.length - 1
      expect(run.some(laid => laid.world === lastWorld && laid.slot === 20 && laid.shop.length === SHOP_OFFERS_MAX)).toBe(true)
      for (const laid of run) {
        if (laid.slot !== 20) {
          expect(laid.shop, `${laid.world}:${laid.slot}`).toEqual([])
          continue
        }
        expect(laid.shop).toHaveLength(SHOP_OFFERS_MAX)
        const sorted = [...laid.shop].sort((a, b) => a.price - b.price || (a.item.id < b.item.id ? -1 : 1))
        expect(laid.shop).toEqual(sorted)
      }
    }
  })

  it('a lap\'s run is a pure function of plan, seed and lap', () => {
    const laid: readonly LaidRound[] = layOutCampaign(FULL_PLAN, 5, 2)
    expect(layOutCampaign(FULL_PLAN, 5, 2)).toEqual(laid)
    expect(laid).toHaveLength(runLength(FULL_PLAN))
  })
})
