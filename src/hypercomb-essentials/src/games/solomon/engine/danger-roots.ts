// games/solomon/engine/danger-roots.ts
//
// The roots of the Root Cellars. A root stone the hero lifts leaves a stub
// that sprouts and grows the stone back. It waits while the hero stands in
// the cell (it never hurts her), it crushes a foe it closes on (her crush),
// and an ember on the stub burns it so the stone never grows back.

import { BRICK, type Cell } from '../rooms/room-format.js'
import { FOE_TUNING, SQUASH_CRUSH_T, TILE } from './constants.js'
import { DANGER_EPSILON, ROOT_REGROW_S, ROOT_WARN_S } from './danger-constants.js'
import { emitEvent } from './events.js'
import { rectOverlapsCell, setTile, solidAt } from './terrain.js'
import type { DangerState } from './tower-types.js'
import type { RoomWorld } from './types.js'

const sameCell = (a: Cell, b: Cell): boolean => a.col === b.col && a.row === b.row

/** Runs the roots for one step: stubs age, warn, burn or grow back. */
export function updateRoots(world: RoomWorld, danger: DangerState, dt: number): void {
  for (const cell of world.level.tower?.marks.rootBuds ?? []) {
    if (danger.burnt.some(burnt => sameCell(burnt, cell))) continue
    const at = danger.stubs.findIndex(stub => sameCell(stub.cell, cell))
    if (at < 0) {
      // A stone lifted since the last step leaves a fresh stub.
      if (!solidAt(world, cell.col, cell.row)) danger.stubs.push({ cell, t: 0, warned: false })
      continue
    }
    const stub = danger.stubs[at]!
    // A stone laid in the stub's cell is a whole stone again.
    if (solidAt(world, cell.col, cell.row)) { danger.stubs.splice(at, 1); continue }
    stub.t += dt
    if (burnStub(world, cell)) {
      danger.stubs.splice(at, 1)
      danger.burnt.push(cell)
      emitEvent(world, { type: 'danger', danger: 'roots', phase: 'end', cell })
      continue
    }
    if (!stub.warned && stub.t >= ROOT_WARN_S - DANGER_EPSILON) {
      stub.warned = true
      emitEvent(world, { type: 'danger', danger: 'roots', phase: 'warn', cell })
    }
    if (stub.t < ROOT_REGROW_S - DANGER_EPSILON) continue
    // It waits for her: a root never closes on the hero.
    if (rectOverlapsCell(world.player, cell.col, cell.row)) continue
    for (const e of world.enemies) {
      if (e.alive && e.kind !== 'panel' && rectOverlapsCell(e, cell.col, cell.row)) crushFoe(world, e)
    }
    setTile(world, cell.col, cell.row, BRICK)
    danger.stubs.splice(at, 1)
    emitEvent(world, { type: 'danger', danger: 'roots', phase: 'start', cell })
  }
}

/** An ember in the stub's cell burns it; the ember is spent. */
function burnStub(world: RoomWorld, cell: Cell): boolean {
  const at = world.fireballs.findIndex(f => Math.floor(f.x / TILE) === cell.col && Math.floor(f.y / TILE) === cell.row)
  if (at < 0) return false
  world.fireballs.splice(at, 1)
  return true
}

/** A root closing on a foe crushes it, and the crush is the hero's: it scores
 *  and is told as a crush, just as a stone she lays on a foe. */
function crushFoe(world: RoomWorld, e: RoomWorld['enemies'][number]): void {
  e.alive = false
  e.squash = SQUASH_CRUSH_T
  world.score += FOE_TUNING[e.kind].score
  emitEvent(world, {
    type: 'kill', cell: { col: Math.floor((e.x + e.w / 2) / TILE), row: Math.floor((e.y + e.h / 2) / TILE) }, cause: 'crush', kind: e.kind,
  })
}
