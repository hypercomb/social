// games/solomon/places/tower-numbers.ts
//
// The numbers of the Tower's economy, named once: what a glint is worth,
// the bonuses, the Vault's candle, how long a climb waits for content, and
// the small rules of the shop, the charms and the keepsakes.

import { VAULT_SPOTS_LIT } from '../rooms/validate-room.js'

/** Every this many points of score is one glint to spend. */
export const GLINT_POINTS = 5000
/** A found glint's points. */
export const GLINT_PICKUP_POINTS = 100
/** The wax bonus is what is left of the candle, divided by this. */
export const WAX_BONUS_DIVISOR = 4
/** The kite multiplies the wax bonus by this. */
export const KITE_WAX_FACTOR = 2
/** Points for clearing a world. */
export const WORLD_CLEAR_BONUS = 5000
/** Points for a whole keepsake set in one climb. */
export const SET_BONUS = 5000
/** Lives a whole keepsake set gives. */
export const SET_LIVES = 1
/** The Vault room's candle. */
export const VAULT_CANDLE = 3000
/** How many of the Vault's glint spots hold a glint: the count its route proof assumes. */
export const VAULT_GLINTS_KEPT = VAULT_SPOTS_LIT
/** How long a climb waits for offered content, in milliseconds, before it uses what it has. */
export const COMPOSE_WAIT_MS = 1000
/** A held Wax drop refills the candle the first time it falls below this share of the room's start. */
export const WAX_DROP_SHARE = 0.2
/** A Key Whistle makes the key's cell glow while Wren is within this many cells. */
export const KEY_FINDER_CELLS = 4
/** A room counts toward the Slow Wick when it is won with at least this share of its candle. */
export const WICK_SHARE = 0.5
/** A won room's tally counts its wax bonus up for this many seconds before the climb goes on. */
export const TALLY_SECONDS = 1.2
/** The summit returns to the foot after this many seconds, or at once on E. */
export const SUMMIT_SECONDS = 3
