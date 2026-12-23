// games/bubble/engine/ladder.ts
//
// THE PROGRESSIVE POINTS ITEM. Each numbered round of a world with a ladder
// grows one points item; taking it climbs the ladder, missing it starts the
// climb again. A fast clear never costs the climb: a round in which the item
// never grew leaves the climb as it was, and an item still lying when the
// round is won counts as taken. Nothing here draws from world.random.

import { LADDER_DELAY, WORLD_WIDTH } from './constants.js'
import { boxCenterX, boxCenterY, distance } from './geometry.js'
import { addScore } from './scoring.js'
import type { ItemState, LadderState, PlayerState, World } from './types.js'
import { emitEvent, roundIsWon, viewBottom } from './world.js'

/** The ladder item lying in the round, if it is. */
function lyingLadderItem(world: World): ItemState | null {
  return world.items.find(item => item.source === 'ladder') ?? null
}

/** The playing bee nearest a point; a tie goes to the lower slot. */
function nearestPlayingBee(world: World, x: number, y: number): PlayerState | null {
  let bee: PlayerState | null = null
  let gap = Infinity
  for (const player of world.players) {
    if (player.phase !== 'playing') continue
    const away = distance(x, y, boxCenterX(player.body), boxCenterY(player.body))
    if (!bee || away < gap || (away === gap && player.slot < bee.slot)) {
      bee = player
      gap = away
    }
  }
  return bee
}

/** A lying ladder item counts as taken: its value goes to the nearest playing
 *  bee and 'take' sounds where it lay. With no bee playing it stays. */
function takeLying(world: World, ladder: LadderState, item: ItemState): void {
  const x = boxCenterX(item.body)
  const y = boxCenterY(item.body)
  const bee = nearestPlayingBee(world, x, y)
  if (!bee) return
  world.items.splice(world.items.indexOf(item), 1)
  addScore(world, bee.slot, item.value)
  ladder.grown = true
  ladder.taken = true
  emitEvent(world, { type: 'ladder', phase: 'take', step: ladder.step, value: item.value, large: ladder.large, x, y })
}

/** In 'playing': once LADDER_DELAY of play has passed, the ladder item's
 *  growth waits its turn, once. An item seen lying has grown. */
export function tickLadder(world: World, dt: number): void {
  // The play clock already counts this step.
  void dt
  const ladder = world.ladder
  if (!ladder || ladder.grown || ladder.taken || world.definition.kind !== 'normal') return
  if (lyingLadderItem(world)) {
    ladder.grown = true
    return
  }
  if (world.playTime < LADDER_DELAY || world.growths.some(growth => growth.kind === 'ladder')) return
  world.growths.push({ kind: 'ladder' })
}

/** A bee took an item: when it is the ladder item, the ladder notes it and
 *  'take' sounds. Its points are the pickup's own. */
export function noteLadderTaken(world: World, item: ItemState): void {
  const ladder = world.ladder
  if (!ladder || item.source !== 'ladder') return
  ladder.grown = true
  if (ladder.taken) return
  ladder.taken = true
  emitEvent(world, {
    type: 'ladder', phase: 'take', step: ladder.step, value: item.value, large: ladder.large,
    x: boxCenterX(item.body), y: boxCenterY(item.body),
  })
}

/** The round was won: a ladder item still lying counts as taken. */
export function finishLadder(world: World): void {
  const ladder = world.ladder
  if (!ladder || ladder.taken) return
  const item = lyingLadderItem(world)
  if (item) takeLying(world, ladder, item)
}

/** The round is left: the climb to carry into the next round. Unchanged when
 *  the item never grew; 0 after the large item; one more when the item was
 *  taken (one that grew during the clear and still lies counts as taken);
 *  otherwise 0, and 'miss' sounds. */
export function leaveLadder(world: World, climb: number): number {
  const ladder = world.ladder
  if (!ladder || world.definition.kind !== 'normal') return climb
  if (!ladder.taken && roundIsWon(world)) {
    const item = lyingLadderItem(world)
    if (item) takeLying(world, ladder, item)
  }
  if (!ladder.grown && !ladder.taken) return climb
  if (!ladder.taken) {
    emitEvent(world, {
      type: 'ladder', phase: 'miss', step: ladder.step, value: ladder.value, large: ladder.large,
      x: WORLD_WIDTH / 2, y: (world.viewTop + viewBottom(world)) / 2,
    })
    return 0
  }
  return ladder.large ? 0 : climb + 1
}
