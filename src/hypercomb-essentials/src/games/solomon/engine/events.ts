// games/solomon/engine/events.ts
//
// What happened in a room this step, as a list the shells drain. Every event
// is emitted at the one place it happens. `emitEvent` also keeps the counters
// the older shells diff (`killFlash`, `pickupCell` …) exactly as they always
// were, and queues the event only once someone has asked to drain, so a shell
// that never drains pays nothing. Nothing else in the engine reads a counter.

import type { BossWord, Cell, CombatSkillId, DangerWord, EnemyKind, ItemKind } from '../rooms/room-format.js'
import type { BattleEnd, KillCause, LifeLostCause, RoomWorld } from './types.js'

export type RoomEvent =
  | { type: 'cast'; cell: Cell; made: boolean }
  | { type: 'fire'; super: boolean }
  | { type: 'pickup'; cell: Cell; kind: ItemKind }
  | { type: 'jump' }
  | { type: 'land'; vy: number }
  | { type: 'kill'; cell: Cell; cause: KillCause; kind: EnemyKind }
  | { type: 'shot'; cell: Cell }
  | { type: 'spawn'; cell: Cell; kind: EnemyKind }
  | { type: 'secret'; cell: Cell; deep: boolean }
  | { type: 'reveal'; cell: Cell; deep: boolean }
  | { type: 'resonance'; cell: Cell; hot: boolean }
  | { type: 'smash'; cell: Cell }
  | { type: 'hurt' }
  | { type: 'life-lost'; cause: LifeLostCause }
  | { type: 'room-won' }
  | { type: 'game-over' }
  | { type: 'hush-open'; cell: Cell }
  | { type: 'duel-won' }
  | { type: 'hush-end'; end: BattleEnd }
  | { type: 'strike' }
  | { type: 'stagger'; cell: Cell }
  | { type: 'parry' }
  | { type: 'ward' }
  | { type: 'ember'; cell: Cell }
  | { type: 'bat' }
  | { type: 'clang' }
  | { type: 'catch' }
  | { type: 'got'; id: CombatSkillId; kind: 'read' | 'taken' | 'again' }
  // Emitted only in Tower rooms.
  | { type: 'danger'; danger: DangerWord; phase: 'warn' | 'start' | 'end'; cell: Cell | null }
  | { type: 'boss-hit'; boss: BossWord; verb: 'ember' | 'crush' | 'drop'; left: number }
  | { type: 'boss-down'; boss: BossWord }
  | { type: 'vault-door'; cell: Cell }
  | { type: 'sconce'; cell: Cell }
  | { type: 'ward-used' }

/** Records one event: its counter and cell fields first, in the order they
 *  were always written, then the queue (only while someone drains). */
export function emitEvent(world: RoomWorld, event: RoomEvent): void {
  switch (event.type) {
    case 'fire': world.fireFlash += 1; break
    case 'pickup': world.pickupFlash += 1; world.pickupCell = event.cell; break
    case 'jump': world.jumpFlash += 1; break
    case 'kill': world.killFlash += 1; world.killCell = event.cell; world.killCause = event.cause; break
    case 'shot': world.shotFlash += 1; world.shotCell = event.cell; break
    case 'spawn': world.spawnFlash += 1; world.spawnCell = event.cell; break
    case 'secret': world.secretFlash += 1; world.secretCell = event.cell; break
    case 'reveal': world.revealFlash += 1; world.revealCell = event.cell; break
    case 'resonance': world.resonanceFlash += 1; world.resonanceCell = event.cell; break
    case 'hush-open': world.hushFlash += 1; world.hushCell = event.cell; break
    case 'duel-won': world.duelFlash += 1; break
    case 'strike': world.strikeFlash += 1; break
    case 'stagger': world.staggerFlash += 1; world.staggerCell = event.cell; break
    case 'parry': world.parryFlash += 1; break
    case 'ward': world.wardFlash += 1; break
    case 'ember': world.emberFlash += 1; world.emberCell = event.cell; break
    case 'bat': world.batFlash += 1; break
    case 'clang': world.clangFlash += 1; break
    case 'catch': world.catchFlash += 1; break
    case 'got': world.gotFlash += 1; world.gotId = event.id; world.gotKind = event.kind; break
    default: break
  }
  if (world.keepEvents) world.events.push(event)
}
