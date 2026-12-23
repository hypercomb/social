// games/bubble/engine/skills.spec.ts
//
// Skill perks: each count rises from its own event, a milestone queues its
// perk and carries the rest, the counts outlive a lost life, and a room's
// start grows the queue beside its bee, two at most and one of each perk.

import { describe, expect, it } from 'vitest'
import type { RoundKind } from '../rounds/round-format.js'
import { arenaRound, arenaWorld } from './arena.test.js'
import { SKILL_CHAIN, SKILL_GROWTH_PER_ROUND, SKILL_MILESTONES, SKILL_PERKS, TILE } from './constants.js'
import { boxesOverlap } from './geometry.js'
import { collectItem } from './items.js'
import { createPlayer, killPlayer } from './player.js'
import { growQueuedPerks, tallySkills } from './skills.js'
import type { GameEvent, PerkKind, PlayerState, SkillKind, World } from './types.js'
import { PERK_KINDS, SKILL_KINDS, noSkills } from './types.js'

function play(playerCount: 1 | 2 = 1, kind: RoundKind = 'normal'): { world: World; players: PlayerState[] } {
  // Ledges give the grown perks somewhere to rest beside the bee.
  const ledges = '..====....====....====....===='
  return arenaWorld(arenaRound({ 20: ledges, 14: ledges }, { kind }), playerCount)
}

const at = (player: PlayerState): { x: number; y: number } => ({ x: player.body.x + player.body.w / 2, y: player.body.y + player.body.h / 2 })

/** The event each counted skill rises on, for bee 0. */
const EVENTS: Readonly<Record<Exclude<SkillKind, 'walk'>, GameEvent>> = {
  blows: { type: 'blow', player: 0 },
  pops: { type: 'pop', cargo: 'enemy', chain: 1, player: 0, x: 0, y: 0 },
  jumps: { type: 'jump', player: 0 },
  traps: { type: 'trap', kind: 'ant', player: 0, x: 0, y: 0 },
  chains: { type: 'defeat', kind: 'ant', chain: SKILL_CHAIN, score: 0, player: 0, shielded: false, factor: 1, x: 0, y: 0 },
  bounces: { type: 'bounce', player: 0, x: 0, y: 0 },
}

describe('tallySkills', () => {
  it('raises each count by one on its own event, and no other count', () => {
    for (const skill of Object.keys(EVENTS) as Exclude<SkillKind, 'walk'>[]) {
      const { world, players } = play()
      world.events.push(EVENTS[skill])
      tallySkills(world)
      expect(players[0].skills, skill).toEqual({ ...noSkills(), [skill]: 1 })
    }
  })

  it('counts walking in tiles from the stride, once', () => {
    const { world, players } = play()
    players[0].stride = TILE * 3
    tallySkills(world)
    tallySkills(world)
    expect(players[0].skills.walk).toBe(3)
    expect(players[0].strideCounted).toBe(TILE * 3)
  })

  it('counts nothing for a pop, a trap or a defeat with no bee, a chain of another length, or a bee that is out', () => {
    const { world, players } = play(2)
    players[1].phase = 'out'
    world.events.push(
      { type: 'pop', cargo: 'enemy', chain: 1, player: -1, x: 0, y: 0 },
      { type: 'trap', kind: 'ant', player: -1, x: 0, y: 0 },
      { type: 'defeat', kind: 'ant', chain: SKILL_CHAIN + 1, score: 0, player: 0, shielded: false, factor: 1, x: 0, y: 0 },
      { type: 'blow', player: 1 },
    )
    players[1].stride = TILE * 5
    tallySkills(world)
    expect(players.map(player => player.skills)).toEqual([noSkills(), noSkills()])
  })

  it('at a milestone queues the perk, says so at the bee, and carries what is over', () => {
    for (const skill of SKILL_KINDS) {
      const { world, players } = play()
      const player = players[0]
      if (skill === 'walk') {
        player.stride = (SKILL_MILESTONES.walk + 2) * TILE
      } else {
        player.skills[skill] = SKILL_MILESTONES[skill] - 1
        world.events.push(EVENTS[skill])
      }
      tallySkills(world)
      expect(player.perkQueue, skill).toEqual([SKILL_PERKS[skill]])
      expect(player.skills[skill], skill).toBe(skill === 'walk' ? 2 : 0)
      expect(world.events.filter(event => event.type === 'skill'), skill).toEqual([
        { type: 'skill', player: 0, skill, perk: SKILL_PERKS[skill], ...at(player) },
      ])
    }
  })

  it('keeps the counts through a lost life; a new bee starts them over', () => {
    const { world, players } = play()
    const player = players[0]
    player.skills.blows = 7
    player.perkQueue.push('mint')
    killPlayer(world, player)
    expect(player.skills.blows).toBe(7)
    expect(player.perkQueue).toEqual(['mint'])
    expect(createPlayer(0).skills).toEqual(noSkills())
  })
})

describe('growQueuedPerks', () => {
  it('grows at most SKILL_GROWTH_PER_ROUND beside the bee, oldest first, keeping the rest for the next room', () => {
    const { world, players } = play()
    players[0].perkQueue.push('mint', 'thistle', 'wings')
    growQueuedPerks(world)
    expect(world.items.map(item => item.power)).toEqual(['mint', 'thistle'].slice(0, SKILL_GROWTH_PER_ROUND))
    for (const item of world.items) expect(item.source).toBe('skill')
    for (const item of world.items) expect(boxesOverlap(item.body, players[0].body)).toBe(false)
    expect(players[0].perkQueue).toEqual(['wings'])
  })

  it('two clover skill perks queued: one grows at this room start and the other at the next', () => {
    const first = play()
    first.players[0].perkQueue.push('clover', 'clover')
    growQueuedPerks(first.world)
    expect(first.world.items.map(item => item.power)).toEqual(['clover'])
    expect(first.players[0].perkQueue).toEqual(['clover'])
    const next = play()
    next.world.players[0] = first.players[0]
    growQueuedPerks(next.world)
    expect(next.world.items.map(item => item.power)).toEqual(['clover'])
    expect(first.players[0].perkQueue).toEqual([])
  })

  it('grows one of each of the nine perks at most, a room start, a repeat waiting behind', () => {
    for (const perk of PERK_KINDS) {
      const other: PerkKind = perk === 'nectar' ? 'shoe' : 'nectar'
      const { world, players } = play()
      players[0].perkQueue.push(perk, perk, other)
      growQueuedPerks(world)
      expect(world.items.map(item => item.power), perk).toEqual([perk, other])
      expect(players[0].perkQueue, perk).toEqual([perk])
    }
  })

  it('records the skill as the source when the perk is taken', () => {
    const { world, players } = play()
    players[0].perkQueue.push('mint')
    growQueuedPerks(world)
    collectItem(world, players[0], world.items[0])
    expect(players[0].perkSources.mint).toEqual({ how: 'skill', row: null, skill: 'blows' })
  })

  it('grows nothing in a bonus, gem, boss or maze room, and leaves a bee that is out its queue', () => {
    for (const kind of ['bonus', 'gem'] as const) {
      const { world, players } = play(1, kind)
      players[0].perkQueue.push('mint')
      growQueuedPerks(world)
      expect(world.items.filter(item => item.kind === 'power'), kind).toEqual([])
      expect(players[0].perkQueue, kind).toEqual(['mint'])
    }
    for (const kind of ['boss', 'maze'] as const) {
      const { world, players } = play()
      Object.assign(world, { definition: { ...world.definition, kind } })
      players[0].perkQueue.push('mint')
      growQueuedPerks(world)
      expect(world.items, kind).toEqual([])
    }
    const { world, players } = play(2)
    players[1].phase = 'out'
    players[1].perkQueue.push('rose')
    growQueuedPerks(world)
    expect(players[1].perkQueue).toEqual(['rose'])
    expect(world.items).toEqual([])
  })
})
