// games/bubble/engine/skills.ts
//
// WHAT A BEE DOES WELL EARNS A PERK. Each step counts the bees' blows, pops,
// jumps, traps, chains, bounces and walking; a count that reaches its mark
// queues a perk, which grows at the start of the next normal room. Counts
// last through a lost life and a continue; a new game starts them over.

import { SKILL_CHAIN, SKILL_GROWTH_PER_ROUND, SKILL_MILESTONES, SKILL_PERKS, TILE } from './constants.js'
import { boxCenterX, boxCenterY } from './geometry.js'
import { spawnPowerUp } from './items.js'
import type { GameEvent, PerkKind, PlayerState, SkillKind, World } from './types.js'
import { emitEvent, playerInSlot } from './world.js'

/** The skill an event counts toward, and the bee it counts for; null when it counts for none. */
function skillOf(event: GameEvent): { readonly skill: SkillKind; readonly slot: number } | null {
  switch (event.type) {
    case 'blow': return { skill: 'blows', slot: event.player }
    case 'jump': return { skill: 'jumps', slot: event.player }
    case 'bounce': return { skill: 'bounces', slot: event.player }
    case 'pop': return event.player === -1 ? null : { skill: 'pops', slot: event.player }
    case 'trap': return event.player === -1 ? null : { skill: 'traps', slot: event.player }
    case 'defeat': return event.player === -1 || event.chain !== SKILL_CHAIN ? null : { skill: 'chains', slot: event.player }
    default: return null
  }
}

/** A count at or over its milestone drops by the milestone (the rest carries
 *  on), its perk joins the bee's queue, and 'skill' is said at the bee. */
function checkMilestone(world: World, player: PlayerState, skill: SkillKind): void {
  const milestone = SKILL_MILESTONES[skill]
  if (!(milestone > 0) || player.skills[skill] < milestone) return
  player.skills[skill] -= milestone
  const perk = SKILL_PERKS[skill]
  player.perkQueue.push(perk)
  emitEvent(world, { type: 'skill', player: player.slot, skill, perk, x: boxCenterX(player.body), y: boxCenterY(player.body) })
}

/** Count this step's events toward each bee's skills; queue a perk at each
 *  mark. Walking counts in tiles from the stride. A bee that is out counts
 *  nothing. */
export function tallySkills(world: World): void {
  for (const event of world.events.slice()) {
    const counted = skillOf(event)
    if (!counted) continue
    const player = playerInSlot(world, counted.slot)
    if (!player || player.phase === 'out') continue
    player.skills[counted.skill] += 1
    checkMilestone(world, player, counted.skill)
  }
  for (const player of world.players) {
    if (player.phase === 'out') continue
    const walked = player.stride - player.strideCounted
    player.strideCounted = player.stride
    if (!(walked > 0)) continue
    player.skills.walk += walked / TILE
    checkMilestone(world, player, 'walk')
  }
}

/** At a normal room's start: each playing bee's queued perks grow beside it,
 *  oldest first, up to SKILL_GROWTH_PER_ROUND and at most one of each perk; a
 *  repeat waits in the queue for the next room, so a skill feeds a perk's
 *  stage once a room at most. A bee that is out keeps its queue, and other
 *  rooms grow nothing. */
export function growQueuedPerks(world: World): void {
  if (world.definition.kind !== 'normal') return
  for (const player of world.players) {
    if (player.phase !== 'playing') continue
    const grown: PerkKind[] = []
    for (let i = 0; i < player.perkQueue.length && grown.length < SKILL_GROWTH_PER_ROUND;) {
      const perk = player.perkQueue[i]
      if (grown.includes(perk) || !spawnPowerUp(world, { kind: perk, near: player, source: 'skill' })) {
        i += 1
        continue
      }
      grown.push(perk)
      player.perkQueue.splice(i, 1)
    }
  }
}
