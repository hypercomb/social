// games/bubble/parts/content-check.spec.ts
//
// The content checks, each proved on a fixture world that passes and on a
// broken copy that fails with the named rule. The fixture is the orchard: a
// carry climb on slot 10, a keys climb on slot 20, a trampoline challenge.

import { describe, expect, it } from 'vitest'
import type { KeepsakeSetRow } from '../engine/types.js'
import { CAMPAIGN } from '../rounds/campaign.js'
import type { RoundDefinition } from '../rounds/round-format.js'
import { BOSS_KINDS, GATHER_LOWEST_ROW, ROUND_ROWS, WORLD_IDS, validateRound } from '../rounds/round-format.js'
import { JAPANESE_HORNET_LOWEST, TILE } from '../engine/constants.js'
import { TASK_WORD_RULES } from './parts-format.js'
import {
  CHALLENGE_RULES, CHALLENGE_WORDS, GROUND_BOSSES, blockingCells, builtBoss, insideWalls, placementFaults, checkBossRoom, checkFixed, checkKeepsakeSet, checkLadder, checkMazeSource, checkPools, checkRound,
  checkShop, checkTasks, ladderOf, lookName, ANY_PRICES,
} from './content-check.js'
import type { OfferRow, TaskRow, WorldFixedSource } from './parts-format.js'
import { FIXTURE_EASY, FIXTURE_FIXED, FIXTURE_HARD, bossRoomFixture, fixtureClimb, fixtureScreen, putCell } from './parts-fixture.test.js'

const screen = fixtureScreen
const put = putCell
const climb = fixtureClimb
const FIXED = FIXTURE_FIXED
const EASY = FIXTURE_EASY
const HARD = FIXTURE_HARD

describe('the fixture world', () => {
  it('reads clean by validateRound, round by round', () => {
    for (const round of [...Object.values(FIXED.fixed), ...EASY, ...HARD]) expect(validateRound(round), round.id).toEqual([])
  })

  it('passes every fixed-slot and pool check', () => {
    expect(checkFixed('orchard', FIXED)).toEqual([])
    expect(checkPools('orchard', EASY, HARD)).toEqual([])
  })
})

describe('every round', () => {
  const round = EASY[0]

  it('refuses hold: the curve is the campaign\'s one lever', () => {
    expect(checkRound({ ...round, hold: 2 })).toEqual([`${round.id}: a pack round never sets hold: the curve is the campaign's one lever`])
  })

  it('refuses blocking material: a block two tiles thick', () => {
    const thick = put(put(round, 10, 12, '#'), 10, 13, '#')
    expect(blockingCells(thick)).toEqual([{ col: 10, row: 12 }, { col: 10, row: 13 }])
    expect(checkRound(thick)).toEqual([`${round.id}: blocking material at row 12 column 10, row 13 column 10`])
    // One tile thick with room above and below is a platform, and passes.
    expect(checkRound(put(round, 10, 12, '#'))).toEqual([])
  })

  it('refuses two trampolines on one screen', () => {
    const pads = put(put(round, 20, ROUND_ROWS - 2, '^'), 22, ROUND_ROWS - 2, '^')
    expect(checkRound(pads)).toEqual([`${round.id}: screen 1 has 2 trampolines; a screen has at most one`])
  })

  it('keeps wave 1\'s placement rules, which every wave 1 round keeps', () => {
    expect(CAMPAIGN.filter(entry => entry.kind === 'normal').flatMap(placementFaults)).toEqual([])
    // A trampoline under the start: the bee on the row 9 ledge, a pad in the row 21 ledge below it.
    const lifted = put(put(round, 4, ROUND_ROWS - 2, '.'), 6, 8, '1')
    const padded = put(lifted, 6, 21, '^')
    expect(validateRound(padded)).toEqual([])
    expect(checkRound(lifted)).toEqual([])
    expect(checkRound(padded)).toEqual([`${round.id}: a trampoline at row 21 lies under start 1`])
    // A giant hornet low beside the bees, and one boxed under a block.
    const low = put(round, 20, 20, 'g')
    expect(checkRound(low)).toContain(`${round.id}: the giant hornet at column 20, row 20 starts 13 rows or more above the bees`)
    const boxed = put(put(round, 22, 4, '#'), 22, 6, 'g')
    expect(validateRound(put(round, 22, 6, 'g'))).toEqual([])
    expect(checkRound(boxed)).toContain(`${round.id}: the giant hornet at column 22, row 6 needs 3 clear rows to fly in`)
    // A spider in open air is refused; one hung right under the row 9 ledge passes.
    expect(checkRound(put(round, 22, 5, 's'))).toContain(`${round.id}: the spider at column 22, row 5 hangs right under a block on its own screen`)
    expect(checkRound(put(round, 6, 11, 's'))).toEqual([])
  })

  it('refuses a copy of a wave 1 map, and takes the wave 1 entry itself', () => {
    const first = CAMPAIGN[0]
    expect(checkRound({ ...first, id: 'orchard-copy' }).filter(fault => fault.includes('its map is'))).toEqual([`orchard-copy: its map is ${first.id}'s; a reused map is wave 1's own entry`])
    expect(checkRound(first).filter(fault => fault.includes('its map is'))).toEqual([])
  })
})

describe('the fixed slots', () => {
  const broken = (slot: number, round: RoundDefinition): WorldFixedSource => ({ ...FIXED, fixed: { ...FIXED.fixed, [slot]: round } })

  it('names a missing slot', () => {
    const { 15: _, ...rest } = FIXED.fixed
    expect(checkFixed('orchard', { ...FIXED, fixed: rest })).toEqual(['orchard: the fixed slots are 1, 5, 10, 15, 20; it gives 1, 5, 10, 20'])
  })

  it('slot 1: at most five pests and no weather', () => {
    expect(checkFixed('orchard', broken(1, screen('orchard-1', 'aaaaaa', 2)))).toEqual(['orchard-1: slot 1 holds at most five pests'])
    expect(checkFixed('orchard', broken(1, screen('orchard-1', 'aaa', 2, { weather: 'gusts' })))).toEqual(['orchard-1: slot 1 has no weather'])
  })

  it('slot 5 sends stinger bubbles', () => {
    expect(checkFixed('orchard', broken(5, screen('orchard-5', 'hhaa', 3)))).toEqual(['orchard-5: slot 5 sends stinger bubbles'])
    expect(checkFixed('orchard', broken(5, screen('orchard-5', 'hhaa', 3, { special: 'honey' })))).toEqual(['orchard-5: slot 5 sends stinger bubbles'])
  })

  it('slots 10 and 20 are goal climbs of 78 and 104 rows with the world\'s goal', () => {
    expect(checkFixed('orchard', broken(10, climb('orchard-10', 4, 'carry')))).toContain('orchard-10: slot 10 is a climb of exactly 78 rows; it has 104')
    expect(checkFixed('orchard', broken(20, climb('orchard-20', 3, 'keys')))).toContain('orchard-20: slot 20 is a climb of exactly 104 rows; it has 78')
    expect(checkFixed('orchard', broken(20, climb('orchard-20', 4, 'carry')))).toContain('orchard-20: slot 20\'s goal in orchard is keys; it says carry')
  })

  it('a climb\'s pests: two to four a band, the signature in two bands, none beside a start or a key', () => {
    const lone = climb('orchard-10', 3, 'carry')
    const thin = { ...lone, map: lone.map.map((line, row) => (row < ROUND_ROWS ? line.replace(/h/g, '.') : line)) }
    expect(checkFixed('orchard', broken(10, thin))).toContain('orchard-10: band 1 holds 0 pests; a band holds two to four')
  })

  it('slot 15 keeps the world\'s challenge', () => {
    const flat = screen('orchard-15', 'hah', 1)
    expect(checkFixed('orchard', broken(15, flat))).toEqual(['orchard-15: the orchard\'s challenge has one or two trampolines'])
    expect(CHALLENGE_RULES.meadow(flat, { enemies: [] } as never)).toBe('the meadow\'s challenge blows gusts')
    expect(CHALLENGE_RULES.storm({ ...flat, weather: 'storm' }, { enemies: [] } as never)).toBeNull()
  })

  it('the orchard\'s slot 15 may carry two trampolines on its one screen, never three, and nowhere else may', () => {
    const two = put(FIXED.fixed[15], 20, ROUND_ROWS - 2, '^')
    const three = put(two, 16, ROUND_ROWS - 2, '^')
    expect(validateRound(two)).toEqual([])
    expect(validateRound(three)).toEqual([])
    expect(checkFixed('orchard', broken(15, two))).toEqual([])
    expect(checkFixed('orchard', broken(15, three))).toEqual([
      'orchard-15: the orchard\'s challenge has one or two trampolines',
      'orchard-15: slot 15 carries at most two trampolines',
    ])
    // The same two-pad screen on any other slot, or as a pool round, keeps the one-a-screen rule.
    const onSlot1 = { ...two, id: 'orchard-1' }
    expect(checkFixed('orchard', broken(1, onSlot1))).toContain('orchard-1: screen 1 has 2 trampolines; a screen has at most one')
    expect(checkRound(two)).toEqual(['orchard-15: screen 1 has 2 trampolines; a screen has at most one'])
    expect(checkFixed('meadow', broken(15, two))).toContain('orchard-15: screen 1 has 2 trampolines; a screen has at most one')
    expect(checkPools('orchard', [{ ...two, id: 'orchard-e1' }, ...EASY.slice(1)], HARD)).toContain('orchard-e1: screen 1 has 2 trampolines; a screen has at most one')
  })

  it('goal markers belong only in slots 10 and 20', () => {
    expect(checkFixed('orchard', broken(1, put(FIXED.fixed[1], 20, 12, '+'))).some(fault => fault.endsWith('goal markers belong only in slots 10 and 20') || fault.includes('+'))).toBe(true)
  })

  it('the world\'s offer is one pot under its any price', () => {
    expect(checkFixed('orchard', { ...FIXED, offer: { item: 'wings', price: 7, world: 'orchard' } })).toEqual(['orchard: its wings costs 6 pots, one under its any price'])
  })

  it('a gem room: kind gem, one screen, eight gems, no pests', () => {
    const gems = (count: number): RoundDefinition => {
      let room = screen('orchard-gem', '', 5, { kind: 'gem' })
      for (let gem = 0; gem < count; gem++) room = put(room, 6 + gem * 2, 20, '*')
      return room
    }
    expect(checkFixed('orchard', { ...FIXED, gem: gems(8) })).toEqual([])
    expect(checkFixed('orchard', { ...FIXED, gem: gems(7) })).toEqual(['orchard-gem: a gem room holds at least eight gems (*)'])
    expect(checkFixed('orchard', { ...FIXED, gem: { ...gems(8), kind: 'normal' } })).toContain('orchard-gem: the gem room is kind gem')
  })
})

describe('the pools', () => {
  it('names the pool sizes', () => {
    expect(checkPools('orchard', EASY.slice(1), HARD)).toEqual(['orchard: the easy pool holds 14 rounds; it has 13'])
    expect(checkPools('orchard', EASY, [...HARD, { ...HARD[0], id: 'orchard-hard-x', map: screen('x', 'hahah', 16).map }])).toEqual(['orchard: the hard pool holds 16 rounds; it has 17'])
  })

  it('an easy round holds 3 to 6 pests; a new hard round 5 to 9 and the signature pest', () => {
    const easy = [screen('orchard-easy-0', 'aa', 0), ...EASY.slice(1)]
    expect(checkPools('orchard', easy, HARD)).toEqual(['orchard-easy-0: an easy round holds 3 to 6 pests; it has 2'])
    const hard = [screen('orchard-hard-0', 'aaaaa', 0), ...HARD.slice(1)]
    expect(checkPools('orchard', EASY, hard)).toEqual(['orchard-hard-0: a new hard round holds the hopper'])
  })

  it('at most one pool round in two carries a pad in the orchard, one in four elsewhere', () => {
    const padded = EASY.map(round => put(round, 24, ROUND_ROWS - 2, '^'))
    expect(checkPools('orchard', padded, HARD)).toEqual([])
    const more = [...padded, ...HARD.slice(0, 2).map(round => put(round, 24, ROUND_ROWS - 2, '^'))]
    expect(checkPools('orchard', more.slice(0, 14), [...more.slice(14), ...HARD.slice(2)])).toEqual(['orchard: 16 pool rounds carry a trampoline; at most one in 2 may'])
  })

  it('refuses a map drawn twice', () => {
    const twice = [...EASY.slice(0, 13), { ...EASY[0], id: 'orchard-easy-again' }]
    expect(checkPools('orchard', twice, HARD)).toEqual(['orchard-easy-again: its map is orchard-easy-0\'s'])
  })
})

const PESTS = { meadow: 'ant', orchard: 'hopper', honeycomb: 'moth', pond: 'wasp', greenhouse: 'beetle', 'night-garden': 'spider', storm: 'hornet', 'royal-chamber': 'giant-hornet' } as const

describe('the rooms and rows', () => {
  it('a boss room: kind boss, one @, a floor of #', () => {
    const room = CAMPAIGN.find(round => round.kind === 'boss')!
    expect(checkBossRoom({ world: room.world, class: 'main', room })).toEqual([])
    expect(checkBossRoom({ world: room.world, class: 'main', room: { ...room, weather: 'gusts' } })).toContain(`${room.id}: a boss room has no weather`)
    expect(checkBossRoom({ world: 'pond', class: 'main', room })).toContain(`${room.id}: its world is pond`)
  })

  it('a boss room of every kind: built and active inside the walls, in no block, a ground boss on a block', () => {
    BOSS_KINDS.forEach((kind, index) => {
      const source = bossRoomFixture(WORLD_IDS[index], kind)
      expect(checkBossRoom(source), kind).toEqual([])
      const built = builtBoss(source.room, index)!
      expect(built, kind).not.toBeNull()
      expect(insideWalls(built.boss.body), kind).toBe(true)
      expect(GROUND_BOSSES.includes(kind) ? built.world.terrain.standsOnBlock(built.boss.body) : true, kind).toBe(true)
    })
  })

  it('a boss room\'s starts stand on the floor, never a ledge', () => {
    const source = bossRoomFixture('meadow', 'stag-beetle')
    const room = put(put(source.room, 4, ROUND_ROWS - 2, '.'), 6, 20, '1')
    expect(validateRound(room)).toEqual([])
    expect(checkBossRoom({ ...source, room })).toEqual(['meadow-boss: start 1 stands on the floor'])
  })

  it('the caterpillar\'s trail lies over its rest ledge', () => {
    // Its @ over column 8: the trail runs left past the ledge's end at column 5.
    expect(checkBossRoom(bossRoomFixture('orchard', 'caterpillar', 8))).toEqual(['orchard-boss: the caterpillar\'s trail leaves its rest ledge at 10 of 15 points'])
  })

  it('the storm room\'s gathering point lies in the cloud\'s band, and the hornet room\'s above the hornet\'s lowest', () => {
    const storm = bossRoomFixture('storm', 'storm-cloud', 22, { gather: { col: 15, row: 6 } })
    expect(validateRound(storm.room)).toEqual([])
    expect(checkBossRoom(storm)).toEqual(['storm-boss: the gathering point (row 6) lies in the cloud\'s band, rows 1 to 4'])
    // Every gathering point validateRound takes (rows 1 to 8) is well above the hornet's lowest, which the rule pins.
    expect(Math.floor(JAPANESE_HORNET_LOWEST / TILE) - 3).toBeGreaterThanOrEqual(GATHER_LOWEST_ROW)
    expect(checkBossRoom(bossRoomFixture('royal-chamber', 'japanese-hornet', 22, { gather: { col: 15, row: GATHER_LOWEST_ROW } }))).toEqual([])
  })

  it('a maze: the validator, its share of the clock, and its table row', () => {
    const map = ['..*...#...$', '.####.#.###', '...a#...#*.', '###.#####..', '*.......#.#', '.#######..#', '...*.#a...#', '####.#.####', '@....#..*..']
    const maze = { id: 'meadow-maze', name: 'Clover Comb', world: 'meadow' as const, map, clock: 45 }
    expect(checkMazeSource({ world: 'meadow', maze })).toEqual([])
    expect(checkMazeSource({ world: 'meadow', maze: { ...maze, clock: 44 } })).toEqual(['meadow-maze: its clock is 45'])
    expect(checkMazeSource({ world: 'meadow', maze: { ...maze, dark: true } })).toEqual(['meadow-maze: it is not dark'])
  })

  it('a ladder grows by a quarter a world, rounded to a score unit', () => {
    expect(ladderOf(0).steps.map(step => step.value)).toEqual([300, 400, 500, 600, 800, 1000, 1200, 1500, 2000])
    expect(ladderOf(1).steps[0]).toEqual({ look: 'cherry-tart', value: 380 })
    expect(ladderOf(7).large).toEqual({ look: 'royal-feast', base: 13750, perClimb: 1380 })
    expect(checkLadder(ladderOf(1), 1)).toEqual([])
    expect(checkLadder(ladderOf(1), 0)).toContain('orchard-ladder: the ladder\'s id is meadow-ladder')
  })

  it('a keepsake set: the world\'s three looks, each named for its look', () => {
    const set: KeepsakeSetRow = {
      id: 'meadow-keepsakes',
      keepsakes: [
        { look: 'buttercup-locket', name: 'Buttercup locket' }, { look: 'grass-whistle', name: 'Grass whistle' }, { look: 'ladybird-button', name: 'Ladybird button' },
      ],
    }
    expect(lookName('night-garden')).toBe('Night garden')
    expect(checkKeepsakeSet(set)).toEqual([])
    expect(checkKeepsakeSet({ ...set, keepsakes: [set.keepsakes[1], set.keepsakes[0], set.keepsakes[2]] })).toHaveLength(1)
    expect(checkKeepsakeSet({ ...set, keepsakes: [{ ...set.keepsakes[0], name: 'Gold locket' }, set.keepsakes[1], set.keepsakes[2]] }))
      .toEqual(['meadow-keepsakes: buttercup-locket is named "Buttercup locket"'])
  })

  it('the shop: every sold item for any world at its price, and never a dealt one', () => {
    const offers: OfferRow[] = Object.entries(ANY_PRICES).map(([item, price]) => ({ item, price: price!, world: 'any' }))
    expect(checkShop(offers)).toEqual([])
    expect(checkShop([...offers.slice(1), { item: 'reed-pipe', price: 4, world: 'any' }])).toEqual([
      'shop: there is no offer of keepsake-hint', 'shop: reed-pipe is dealt by the plan, never sold',
    ])
  })

  it('the tasks: their share, words and rewards', () => {
    const rows: TaskRow[] = []
    const add = (world: string, word: TaskRow['word'], extra: Partial<TaskRow>, points: boolean): void => {
      const index = Object.keys(PESTS).indexOf(world)
      const first = ladderOf(Math.max(0, index)).steps[0]
      rows.push({
        id: `task-${rows.length + 1}`, word, count: null, seconds: null, pest: null, world, tier: 'any', ...extra,
        reward: points ? { kind: 'points', look: first.look, value: first.value * 3 } : { kind: 'item', item: 'clover' },
      })
    }
    /** A row's count and seconds as its word's rule asks: the least count, the most seconds. */
    const fit = (word: TaskRow['word']): Partial<TaskRow> => ({ count: TASK_WORD_RULES[word].count?.[0] ?? null, seconds: TASK_WORD_RULES[word].seconds?.[1] ?? null })
    for (const [world, pest] of Object.entries(PESTS)) {
      add(world, 'trap', { count: 2, seconds: 30, pest }, false)
      add(world, 'chain', { count: 2, seconds: 30 }, true)
      const suits = CHALLENGE_WORDS[world as keyof typeof PESTS][0]
      add(world, suits, fit(suits), false)
      add(world, 'no-floor', {}, true)
    }
    const ANY: readonly TaskRow['word'][] = ['letters', 'letters', 'letters', 'treats', 'treats', 'treats', 'specials', 'specials', 'specials', 'quick-clear', 'quick-clear', 'few-blows', 'few-blows', 'bounces']
    for (const word of ANY) add('any', word, fit(word), rows.length % 2 === 0)
    expect(Math.abs(rows.filter(row => row.reward.kind === 'item').length * 2 - rows.length)).toBeLessThanOrEqual(1)
    expect(checkTasks(rows, null)).toEqual([])
    const changed = (id: string, change: Partial<TaskRow>): TaskRow[] => rows.map(row => (row.id === id ? { ...row, ...change } : row))
    expect(checkTasks(changed('task-1', { reward: { kind: 'item', item: 'waggle-compass' } }), null)).toEqual(['task-1: waggle-compass is dealt by the plan, never a task reward'])
    expect(checkTasks(changed('task-2', { reward: { kind: 'points', look: 'clover-bun', value: 1000 } }), null)).toEqual(['task-2: its points are clover-bun 900'])
    expect(checkTasks(rows.filter(row => !(row.world === 'storm' && row.word === 'unhurt')), null)).toEqual([
      'tasks: storm has 3 rows; a world has at least 4', 'tasks: storm has a task that suits its challenge (unhurt)', 'tasks: unhurt is used 2 times; every word at least 3',
    ])
    // Every world's challenge: a pond with no specials or letters row is named.
    const pond = rows.map(row => (row.world === 'pond' && row.word === 'specials' ? { ...row, word: 'treats' as const, count: 3, seconds: 60 } : row))
    expect(checkTasks(pond, null)).toEqual(['tasks: pond has a task that suits its challenge (specials or letters)'])
    expect(checkTasks(changed('task-1', { pest: 'wasp' }), null)).toEqual(['tasks: meadow has a trap of its ant'])
    const letters = rows.find(row => row.word === 'letters')!
    expect(checkTasks(changed(letters.id, { seconds: 47 }), null)).toEqual([`${letters.id}: letters need at least 48 seconds`])
    expect(checkTasks(changed('task-1', { tier: 'easy', count: 3 }), null)).toEqual(['task-1: an easy trap asks at most 2'])
    expect(checkTasks(rows.slice(0, 39), null)).toContain('tasks: at least 40 rows; there are 39')
  })
})
