// games/solomon/engine/pens.test.ts
//
// The small walled rooms the engine's own specs run their tapes in: one pen
// per foe kind, a mirror pen, a secrets pen and the close fight with and
// without the whole kit. (The golden traces keep their own pens in
// places/golden-trace.test.ts; these never feed a stored trace.)

import { Engine } from './engine.js'
import { START_LIVES } from './constants.js'
import type { Random } from './random.js'
import { fromAscii, type CombatSkillId, type LevelDef } from '../rooms/room-format.js'

const FULL_KIT: readonly CombatSkillId[] = ['stand', 'ward', 'sickle', 'ember', 'sling', 'hold']

/** A small walled room with a platform, a key and one line of cast. */
function pen(name: string, middle: string, high = '#..................#'): LevelDef {
  return fromAscii(name, [
    '####################',
    '#D.................#',
    high,
    '#..........BBB.....#',
    '#..................#',
    '#....BB........K...#',
    middle,
    '####################',
  ])
}

export interface Pen { readonly name: string; readonly level: () => LevelDef; readonly kit?: boolean }

/** One pen per foe kind, a mirror pen, a secrets pen and the close fight with and without the kit. */
export const PENS: readonly Pen[] = [
  { name: 'goblin', level: () => pen('finite-goblin', '#..P........g..BB..#') },
  { name: 'gargoil', level: () => pen('finite-gargoil', '#..P........r..BB..#') },
  { name: 'dragon', level: () => pen('finite-dragon', '#..P........a..BB..#') },
  { name: 'saramandor', level: () => pen('finite-saramandor', '#..P........s..BB..#') },
  { name: 'ghost', level: () => pen('finite-ghost', '#..P...........BB..#', '#..........h.......#') },
  { name: 'neul', level: () => pen('finite-neul', '#..P...........BB..#', '#.........l........#') },
  { name: 'sparkball', level: () => pen('finite-sparkball', '#..P...........BB..#', '#.......k..........#') },
  { name: 'demonhead', level: () => pen('finite-demonhead', '#..P...........BB..#', '#.........o........#') },
  { name: 'panel', level: () => pen('finite-panel', '#..P...........BB..#', '#.................n#') },
  { name: 'mirror', level: () => pen('finite-mirror', '#..P...........BB..#', '#.....M.......m....#') },
  { name: 'secrets', level: () => pen('finite-secrets', '#..P...f./.t.+.@...#', '#..b...........u...#') },
  { name: 'hush', level: () => pen('finite-hush', '#..P..A.....g..BB..#') },
  { name: 'hush-kit', kit: true, level: () => pen('finite-hush-kit', '#..P.V.S...g.r.BB..#') },
]

export function startPen(p: Pen): Engine {
  const engine = new Engine(p.level())
  if (p.kit) {
    engine.kit.push(...FULL_KIT)
    engine.weapon = 'sickle'
    engine.spell = 'ward'
    engine.applyBarriers()
  }
  return engine
}

/** A room that has stopped (won or out of lives) starts over, as the shells do. */
export function restartIfStopped(engine: Engine): void {
  if (engine.state === 'gameover') { engine.lives = START_LIVES; engine.spawn() }
  else if (engine.state !== 'playing') engine.spawn()
}

/** Seeded input: held keys change now and then, and an action lands on some steps. */
export function randomTape(random: Random): (engine: Engine) => void {
  return engine => {
    if (random.chance(0.1)) {
      engine.input.left = random.chance(0.4)
      engine.input.right = !engine.input.left && random.chance(0.5)
      engine.input.down = random.chance(0.15)
      engine.input.jump = random.chance(0.3)
    }
    if (!random.chance(0.06)) return
    const action = random.integer(0, 6)
    if (action === 0) engine.cast()
    else if (action === 1) engine.fireball()
    else if (action === 2) engine.strike()
    else if (action === 3) engine.castSpell()
    else if (action === 4) engine.interact()
    else if (action === 5) engine.nextWeapon()
    else engine.nextSpell()
  }
}
