// games/solomon/engine/tower-types.ts
//
// The running state of a Tower room's danger and boss: plain data the danger
// and boss systems write each step and the art reads. A Tower room is never
// saved, so none of this is ever written to a save.

import type { BossWord, Cell, DangerWord } from '../rooms/room-format.js'
import type { Body } from './types.js'

/** A root stone's stub: `t` is seconds since the stone was lifted. */
export interface RootStub { readonly cell: Cell; t: number; warned: boolean }

/** A crumbling stone. `held` once a body has landed on it, `t` seconds into the
 *  hold; `gone` is the seconds left before it forms again (absent while it stands). */
export interface CrumbleStone { readonly cell: Cell; held: boolean; t: number; gone?: number }

/** The room's danger as it runs. Every field is there whatever the danger;
 *  only its own are ever more than empty. */
export interface DangerState {
  readonly word: DangerWord
  /** Seconds the danger has run. */
  t: number
  /** Root stubs waiting to grow back, and the cells whose stubs an ember burnt. */
  stubs: RootStub[]
  burnt: Cell[]
  /** Every crumbling stone of the room, and the cells where the hero laid her own stone. */
  crumbling: CrumbleStone[]
  laid: Cell[]
  /** The water's top row, fractional: water fills it and every row below. The
   *  room's height when it has no water. */
  surface: number
  /** The draught: -1 blowing left, 1 right, 0 calm; `warn` while it gathers. */
  gust: -1 | 0 | 1
  warn: boolean
  /** Sconces an ember has lit. */
  lit: Cell[]
}

/** What a boss throws: kiln coals, spring sparks, tin feathers. Each kills on touch. */
export interface BossBolt { x: number; y: number; vx: number; vy: number; life: number; readonly kind: 'coal' | 'spark' | 'feather' }

/** The room's boss as it runs. */
export interface BossState {
  readonly word: BossWord
  /** Hits left, and how many it started with. */
  hp: number
  readonly maxHp: number
  /** Its box, in room pixels. */
  readonly body: Body
  /** Where it stands at the start, and where it climbs back to after a drop. */
  readonly home: { readonly x: number; readonly y: number }
  /** The way it faces now, and the way it faces at home (into the room). */
  facing: 1 | -1
  readonly homeFacing: 1 | -1
  /** The step it is in (each boss has its own words) and seconds in it. */
  mode: string
  t: number
  /** Steps of its cycle done since its last opening (hops, exhales, turns). */
  count: number
  /** Seconds left it cannot be hurt after a hit; it flashes meanwhile. */
  mercy: number
  /** 2 once its hits are down to half. */
  phase: 1 | 2
  /** The weak spot a stone (crush) or an ember can reach this step; null while shut. */
  crushCell: Cell | null
  emberCell: Cell | null
  /** True while nothing can hurt it but a drop (hidden in its shell). */
  armoured: boolean
  /** True while it flies or swims: no fall, so no drop. */
  flying: boolean
  /** Its height when it last stood on whole footing, for the drop: a short
   *  fall onto what is left of its footing keeps it, so a drop is measured
   *  from there, never from a ledge it was let down onto. */
  airY: number | null
  /** The root stones Old Taproot's last run grew; they sink back when its crown closes. */
  sprouted: Cell[]
  /** Seconds left lying where it fell after a drop, before it climbs back. */
  rest: number
  /** The stones it stood on at home (its plinth, its shelf), put back when it climbs back. */
  readonly footing: Cell[]
  bolts: BossBolt[]
  /** Its own wind on bodies in the air, in pixels a second, signed; 0 is still (the Weathercock's gusts). */
  wind: number
  /** Seconds left that her lantern shines short (the Mainspring's landings). */
  dim: number
  /** A spot it has picked: where to hop, where to swim. */
  aimX: number
  aimY: number
  /** Seconds before its body can hurt her again, after a ward took a blow. */
  spare: number
  /** The hero's lives when it last looked: one fewer means she fell and it starts its cycle again. */
  lives: number
  /** The weak spot open at the end of the last step, and whether a stone stood in it then. */
  watch: Cell | null
  watchSolid: boolean
  /** True once it is beaten. */
  down: boolean
}

/** What the shared boss code lends each boss for its own steps. */
export interface BossKit {
  /** A step along the floor; false when stone or the edge of its footing stopped it. */
  walk(dx: number): boolean
  /** A vertical move; true when it met stone. */
  moveY(dy: number): boolean
  /** Its claw, its body or its bolt reached her. */
  hurtHero(): void
}
