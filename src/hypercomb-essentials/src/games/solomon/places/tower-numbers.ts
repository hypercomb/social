// games/solomon/places/tower-numbers.ts
//
// The numbers of the Tower's economy, named once: what a glint is worth,
// the bonuses, the Vault's candle, how long a climb waits for content.

/** Every this many points of score is one glint to spend. */
export const GLINT_POINTS = 5000
/** A found glint's points. */
export const GLINT_PICKUP_POINTS = 100
/** The wax bonus is what is left of the candle, divided by this. */
export const WAX_BONUS_DIVISOR = 4
/** Points for clearing a world. */
export const WORLD_CLEAR_BONUS = 5000
/** Points for a whole keepsake set in one climb. */
export const SET_BONUS = 5000
/** The Vault room's candle. */
export const VAULT_CANDLE = 3000
/** How long a climb waits for offered content, in milliseconds, before it uses what it has. */
export const COMPOSE_WAIT_MS = 1000
