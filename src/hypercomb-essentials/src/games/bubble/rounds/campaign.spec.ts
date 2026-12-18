// games/bubble/rounds/campaign.spec.ts

import { describe, expect, it } from 'vitest'
import { gemForRow } from '../engine/items.js'
import { GEM_KINDS } from '../engine/types.js'
import { CAMPAIGN, numberedRoundCount, roundLabel, roundNumbered } from './campaign.js'
import { GEM_ROOMS } from './gem-rooms.js'
import { checkPlayed } from './played.test.js'
import type { RoundDefinition, RoundKind } from './round-format.js'
import { ROUND_ROWS, WORLD_IDS, parseRound, validateRound } from './round-format.js'

describe('the campaign', () => {
  it('holds 43 rounds: 40 numbered, three bonus rooms, the boss last', () => {
    expect(CAMPAIGN).toHaveLength(43)
    expect(CAMPAIGN.filter(round => round.kind === 'bonus')).toHaveLength(3)
    expect(CAMPAIGN.filter(round => round.kind === 'boss')).toHaveLength(1)
    expect(CAMPAIGN[CAMPAIGN.length - 1].kind).toBe('boss')
  })

  it('walks the worlds in order, a bonus room after the second, fourth and sixth', () => {
    const order = CAMPAIGN.map(round => (round.kind === 'bonus' ? `bonus:${round.world}` : round.world))
    const expected: string[] = []
    WORLD_IDS.forEach((world, i) => {
      for (let n = 0; n < 5; n++) expected.push(world)
      if (i === 1 || i === 3 || i === 5) expected.push(`bonus:${world}`)
    })
    expect(order).toEqual(expected)
  })

  it('every id is unique and every round validates', () => {
    expect(new Set(CAMPAIGN.map(round => round.id)).size).toBe(CAMPAIGN.length)
    for (const round of CAMPAIGN) expect(validateRound(round), round.id).toEqual([])
  })

  it('labels rounds 1 to 40, skipping bonus rooms', () => {
    expect(roundLabel(CAMPAIGN, 0)).toBe('Round 1')
    expect(roundLabel(CAMPAIGN, 10)).toBe('Bonus room')
    expect(roundLabel(CAMPAIGN, 11)).toBe('Round 11')
    expect(roundLabel(CAMPAIGN, 41)).toBe('Round 39')
    expect(roundLabel(CAMPAIGN, 42)).toBe('Final round')
  })

  it('finds a round by the number people see, and nothing outside 1 to 40', () => {
    expect(numberedRoundCount(CAMPAIGN)).toBe(40)
    expect(roundNumbered(CAMPAIGN, 1)).toBe(0)
    expect(roundNumbered(CAMPAIGN, 11)).toBe(11)
    expect(roundNumbered(CAMPAIGN, 39)).toBe(41)
    expect(roundNumbered(CAMPAIGN, 40)).toBe(42)
    for (const outside of [0, -1, 41, 1.5]) expect(roundNumbered(CAMPAIGN, outside)).toBe(-1)
    CAMPAIGN.forEach((round, index) => {
      if (round.kind !== 'normal') return
      const number = Number(roundLabel(CAMPAIGN, index).replace('Round ', ''))
      expect(roundNumbered(CAMPAIGN, number)).toBe(index)
    })
  })
})

/** The gem rooms, in the order the worlds come. */
const ROOMS: readonly RoundDefinition[] = WORLD_IDS.flatMap(world => GEM_ROOMS[world] ?? [])

describe('gem rooms', () => {
  const of = (kind: RoundKind, id: string): RoundDefinition => ({ ...CAMPAIGN[0], id, kind })

  it('stand outside the campaign: one for every world but the royal chamber', () => {
    expect(CAMPAIGN.some(round => round.kind === 'gem')).toBe(false)
    expect(Object.keys(GEM_ROOMS).sort()).toEqual(WORLD_IDS.filter(world => world !== 'royal-chamber').sort())
  })

  it('are each one screen of its own world, called <world>-gem, with no pests and no special', () => {
    for (const world of WORLD_IDS) {
      const room = GEM_ROOMS[world]
      if (!room) continue
      expect(room.kind, world).toBe('gem')
      expect(room.id, world).toBe(`${world}-gem`)
      expect(room.world, room.id).toBe(world)
      expect(room.map, room.id).toHaveLength(ROUND_ROWS)
      expect(parseRound(room).enemies, room.id).toEqual([])
      expect(room.special, room.id).toBeUndefined()
    }
  })

  it('every room plays: validateRound finds nothing wrong', () => {
    for (const room of ROOMS) expect(validateRound(room), room.id).toEqual([])
  })

  it('hold eight gems or more, of every kind: some on every quarter of the room\'s height', () => {
    for (const room of ROOMS) {
      const treats = parseRound(room).treats
      expect(treats.length, room.id).toBeGreaterThanOrEqual(8)
      const kinds = new Set(treats.map(treat => gemForRow(treat.row, room.map.length)))
      expect([...GEM_KINDS].filter(kind => !kinds.has(kind)), room.id).toEqual([])
    }
  })

  it('every room is its own map with its own name and id, none of them a campaign round\'s', () => {
    const facets: readonly ((round: RoundDefinition) => string)[] = [round => round.map.join('\n'), round => round.name, round => round.id]
    for (const facet of facets) {
      const campaign = new Set(CAMPAIGN.map(facet))
      expect(new Set(ROOMS.map(facet)).size).toBe(ROOMS.length)
      expect(ROOMS.filter(room => campaign.has(facet(room))).map(room => room.id)).toEqual([])
    }
  })

  it('are labelled and never numbered, as bonus rooms are', () => {
    const rounds = [of('normal', 'a'), of('gem', 'g'), of('normal', 'b'), of('bonus', 'h'), of('boss', 'z')]
    expect(rounds.map((_, index) => roundLabel(rounds, index))).toEqual(['Round 1', 'Gem room', 'Round 2', 'Bonus room', 'Final round'])
    expect(numberedRoundCount(rounds)).toBe(3)
    expect([1, 2, 3].map(number => roundNumbered(rounds, number))).toEqual([0, 2, 4])
  })
})

// Played: a bee gets to every surface and back, touches every gem and the
// gathering point, and every bubble floats to the gathering point
// (played.test.ts). One room: `-t meadow-gem`.
checkPlayed(ROOMS, { bubbles: 'gathers' })
