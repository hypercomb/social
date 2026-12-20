// games/bubble/engine/compass.ts
//
// THE WAGGLE COMPASS. While a bee holds it, a stinger bubble it pops fires a
// guided stinger at a pest up, down, ahead or behind it, one in each
// direction that has one. The aim traces a ghost of the very stinger, so the
// aim and the hit are the same floats. It imports no system that imports it.

import { BUBBLE_RADIUS, COMPASS_TRACE_TIME, STEP, WORLD_WIDTH } from './constants.js'
import { boxCenterX, boxCenterY, boxesOverlap, circleTouchesBox } from './geometry.js'
import { fireBeeStinger, fireStingerToward, flyProjectile, stingerShape } from './projectiles.js'
import type { EnemyState, PlayerState, ProjectileState, StingerAim, World } from './types.js'
import { emitEvent, pestAimable, viewBottom } from './world.js'

/** Does the ghost stinger touch this pest as the real one's hit test would? */
function ghostReaches(world: World, ghost: ProjectileState, pest: EnemyState): boolean {
  if (pest.phase !== 'trapped') return boxesOverlap(ghost.body, pest.body)
  const bubble = world.bubbles.find(candidate => candidate.cargo.type === 'enemy' && candidate.cargo.enemyId === pest.id)
  return bubble !== undefined && circleTouchesBox(bubble.x, bubble.y, BUBBLE_RADIUS, ghost.body)
}

/** Fly a ghost of an aimed stinger from (x, y) along (dx, dy) with the world
 *  held still: true when it reaches the pest before a block, the round's or
 *  the view's edge, or COMPASS_TRACE_TIME. */
function traceReaches(world: World, shooter: PlayerState, x: number, y: number, dx: number, dy: number, pest: EnemyState): boolean {
  const shape = stingerShape(x, y, dx, dy)
  const ghost: ProjectileState = {
    id: 0, kind: 'bee-stinger', body: shape.body, vx: shape.vx, vy: shape.vy, age: 0,
    owner: shooter.slot, chainId: 0, spent: false, aim: { enemyId: pest.id, turned: 0 },
  }
  while (ghost.age <= COMPASS_TRACE_TIME) {
    if (flyProjectile(world, ghost, STEP) !== 'flies') return false
    if (ghostReaches(world, ghost, pest)) return true
  }
  return false
}

/** For each direction from the shooter's middle, the pest its guided
 *  stinger would reach, in the order ahead, behind, up, down. Pure. */
export function aimStingers(world: World, shooter: PlayerState): StingerAim[] {
  const x = boxCenterX(shooter.body)
  const y = boxCenterY(shooter.body)
  const facing = shooter.facing
  const bottom = viewBottom(world)
  const ways: readonly { readonly dx: -1 | 0 | 1; readonly dy: -1 | 0 | 1 }[] = [
    { dx: facing, dy: 0 }, { dx: facing === 1 ? -1 : 1, dy: 0 }, { dx: 0, dy: -1 }, { dx: 0, dy: 1 },
  ]
  const groups: EnemyState[][] = ways.map(() => [])
  for (const pest of world.enemies) {
    if (!pestAimable(pest)) continue
    const px = boxCenterX(pest.body)
    const py = boxCenterY(pest.body)
    if (py < world.viewTop || py > bottom || px < 0 || px > WORLD_WIDTH) continue
    const dx = px - x
    const dy = py - y
    if (dx === 0 && dy === 0) continue
    const way = Math.abs(dx) >= Math.abs(dy) ? (dx * facing > 0 ? 0 : 1) : dy < 0 ? 2 : ways.length - 1
    groups[way].push(pest)
  }
  const aims: StingerAim[] = []
  ways.forEach((way, index) => {
    const nearest = groups[index]
      .map(pest => ({ pest, gap: (boxCenterX(pest.body) - x) ** 2 + (boxCenterY(pest.body) - y) ** 2 }))
      .sort((a, b) => a.gap - b.gap)
    for (const { pest } of nearest) {
      if (!traceReaches(world, shooter, x, y, way.dx, way.dy, pest)) continue
      aims.push({ dx: way.dx, dy: way.dy, enemyId: pest.id, x: boxCenterX(pest.body), y: boxCenterY(pest.body) })
      break
    }
  })
  return aims
}

/** A stinger bubble burst for a bee holding the compass: one guided stinger
 *  along each aimed direction, all in `chainId`; with none aimed, the plain
 *  single shot the way the bee faces. */
export function fireVolley(world: World, shooter: PlayerState, chainId: number): void {
  const x = boxCenterX(shooter.body)
  const y = boxCenterY(shooter.body)
  const aims = aimStingers(world, shooter)
  if (!aims.length) {
    fireBeeStinger(world, x, y, shooter.facing, shooter.slot, chainId)
    return
  }
  for (const aim of aims) fireStingerToward(world, x, y, aim.dx, aim.dy, shooter.slot, chainId, { enemyId: aim.enemyId, turned: 0 })
  emitEvent(world, { type: 'aimed-stingers', player: shooter.slot, x, y, aims })
}

/** In 'playing', push the dealt compass's growth once COMPASS_DELAY has passed. */
export function tendCompass(world: World): void {
  const due = world.compassDue
  if (!due || due.pushed || world.playTime < due.at) return
  world.growths.push({ kind: 'compass', row: due.row })
  due.pushed = true
}
