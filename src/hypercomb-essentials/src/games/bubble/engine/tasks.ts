// games/bubble/engine/tasks.ts
//
// A ROUND'S TASK: a word the bees may meet (a chain, a quick clear, no floor,
// …) for a reward. Each step in play counts this step's events toward it and
// runs its clock; the words judged at the clear are settled when the round is
// won. A task met pushes its reward onto world.growths, which grows it in
// turn; a task missed goes quiet. Nothing here draws from world.random.

import { floorRowOf } from '../rounds/round-format.js'
import { TILE, WORLD_WIDTH } from './constants.js'
import { boxBottom, boxCenterX, boxCenterY } from './geometry.js'
import type { GameEvent, PlayerSlot, PlayerState, TaskState, World } from './types.js'
import { emitEvent, playerInSlot, viewBottom } from './world.js'

/** Does this round hold a task still open? Only a numbered round outside a
 *  goal climb carries one. */
function openTask(world: World): TaskState | null {
  const task = world.task
  if (!task || task.state !== 'open' || world.definition.kind !== 'normal' || world.climb) return null
  return task
}

/** The bee in play with the higher score; a tie goes to the lower slot. */
function leadingBee(world: World): PlayerState | null {
  let bee: PlayerState | null = null
  for (const player of world.players) {
    if (player.phase === 'out') continue
    if (!bee || player.score > bee.score || (player.score === bee.score && player.slot < bee.slot)) bee = player
  }
  return bee
}

/** The task is met by this bee (the leading bee when none is named): 'done'
 *  sounds at it and its reward waits its turn to grow beside it. */
function taskDone(world: World, task: TaskState, slot: PlayerSlot | -1): void {
  const bee = (slot >= 0 ? playerInSlot(world, slot) : undefined) ?? leadingBee(world) ?? world.players[0]
  if (!bee) return
  task.state = 'done'
  const x = boxCenterX(bee.body)
  const y = boxCenterY(bee.body)
  emitEvent(world, { type: 'task', phase: 'done', word: task.word, player: bee.slot, x, y })
  world.growths.push({ kind: 'reward', reward: task.reward, row: task.row, player: bee.slot, x, y })
}

/** The task is missed, quietly: at the bee that missed it, or the view's middle. */
function taskMissed(world: World, task: TaskState, slot: PlayerSlot | -1): void {
  task.state = 'missed'
  task.missedAt = world.playTime
  const bee = slot >= 0 ? playerInSlot(world, slot) : undefined
  const x = bee ? boxCenterX(bee.body) : WORLD_WIDTH / 2
  const y = bee ? boxCenterY(bee.body) : (world.viewTop + viewBottom(world)) / 2
  emitEvent(world, { type: 'task', phase: 'missed', word: task.word, player: bee ? bee.slot : -1, x, y })
}

/** Is this bee standing on the map's floor row? */
function onFloorRow(world: World, player: PlayerState): boolean {
  return player.grounded && Math.round(boxBottom(player.body) / TILE) >= floorRowOf(world.round.cells)
}

/** "No floor": a bee is armed the first time it is airborne or stands off
 *  the floor row, and an armed bee standing on it misses the task. A bee
 *  that is not playing (tumbling, out) is disarmed: it comes back at its start. */
function watchFloor(world: World, task: TaskState): void {
  for (const player of world.players) {
    if (player.phase !== 'playing') {
      task.floorArmed[player.slot] = false
      continue
    }
    if (!onFloorRow(world, player)) task.floorArmed[player.slot] = true
    else if (task.floorArmed[player.slot]) {
      taskMissed(world, task, player.slot)
      return
    }
  }
}

/** One event's count toward the task; true when it settled the task. */
function countEvent(world: World, task: TaskState, event: GameEvent): boolean {
  switch (task.word) {
    case 'chain':
      if (event.type !== 'defeat') return false
      task.progress = Math.max(task.progress, event.chain)
      break
    case 'letters':
      if (event.type !== 'letter') return false
      task.progress += 1
      break
    case 'trap':
      if (event.type !== 'trap' || event.kind !== task.pest) return false
      task.progress += 1
      break
    case 'treats':
      // Only a pest's drop counts: never the ladder item or a reward.
      if (event.type !== 'collect' || event.source !== 'drop') return false
      task.progress += 1
      break
    case 'bounces':
      if (event.type !== 'bounce') return false
      task.progress += 1
      break
    case 'specials':
      if (event.type !== 'special') return false
      task.progress += 1
      break
    case 'few-blows':
      if (event.type !== 'blow') return false
      task.progress += 1
      if (task.progress <= task.count) return false
      taskMissed(world, task, event.player)
      return true
    case 'unhurt':
      if (event.type !== 'death') return false
      taskMissed(world, task, event.player)
      return true
    case 'quick-clear':
    case 'no-floor':
      return false
    default: {
      const unhandled: never = task.word
      throw new Error(`unknown task word ${String(unhandled)}`)
    }
  }
  if (task.progress < task.count) return false
  taskDone(world, task, 'player' in event ? event.player : -1)
  return true
}

/** Each step in play: count this step's events toward the task, run its
 *  clock, and mark it done or missed. A clock that runs out misses it. */
export function watchTask(world: World, dt: number): void {
  const task = openTask(world)
  if (!task) return
  for (const event of world.events) {
    if (countEvent(world, task, event)) return
  }
  if (task.word === 'no-floor') {
    watchFloor(world, task)
    return
  }
  if (!Number.isFinite(task.clock)) return
  task.clock = Math.max(0, task.clock - dt)
  if (task.clock <= 0) taskMissed(world, task, -1)
}

/** The round was won: a word judged at the clear is met now, by the bee with
 *  the higher score. A counted word still short of its count is missed. */
export function finishTask(world: World): void {
  const task = openTask(world)
  if (!task) return
  switch (task.word) {
    case 'quick-clear':
    case 'no-floor':
    case 'few-blows':
    case 'unhurt':
      taskDone(world, task, -1)
      return
    case 'chain':
    case 'letters':
    case 'trap':
    case 'treats':
    case 'bounces':
    case 'specials':
      taskMissed(world, task, -1)
      return
    default: {
      const unhandled: never = task.word
      throw new Error(`unknown task word ${String(unhandled)}`)
    }
  }
}
