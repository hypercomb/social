import type { EnemyState } from './types.js'
import type { EnemyKind } from '../rounds/round-format.js'

import { CHAIN_RAYS, HOPPER_OPENING, MOTH_OPENING, HUNTER_SLOPE } from './constants.js'
export { CHAIN_RAYS, OPENING_POINTS, OPENING_CAP } from './constants.js'

export const FIELD_GUIDE: Record<EnemyKind, readonly [string, string]> = {
  ant: ['Scout · Ant', 'Lead it up a ledge. Catch it on the way up.'],
  beetle: ['Ram · Beetle', 'Its horn breaks shots head-on during a rush. Vault over it and catch it resting.'],
  hopper: ['Spring · Hopper', 'Watch the back legs. Catch it crouching just before takeoff.'],
  hornet: ['Sentry · Hornet', 'Step into its lane, then catch it as the tail curls to fire.'],
  wasp: ['Dart · Wasp', 'Read the ricochet off a wall. Intercept a downward dive.'],
  moth: ['Luna · Moth', 'Draw it to your height. Catch it at the bottom of its weave.'],
  spider: ['Spinner · Spider', 'Lure it down the thread. Catch it while it hangs still.'],
  'giant-hornet': ['Hunter · Giant hornet', 'Change levels to force a steep turn. Catch it flying nearly vertically.'],
}

/** Read the same simulation instant for the on-screen cue and the actual shot. */
export function hasOpening(enemy: EnemyState): boolean {
  if (enemy.phase !== 'active') return false
  switch (enemy.kind) {
    case 'ant': return enemy.action === 'jump' && enemy.vy < 0
    case 'beetle': return enemy.action === 'rest'
    case 'hopper': return enemy.action === 'wait' && enemy.actionTime <= HOPPER_OPENING
    case 'hornet': return enemy.action === 'aim'
    case 'wasp': return enemy.vy > 0
    case 'moth': return Math.sin(enemy.wave) > MOTH_OPENING
    case 'spider': return enemy.action === 'hang'
    case 'giant-hornet': return Math.abs(enemy.vy) > HUNTER_SLOPE * Math.abs(enemy.vx)
  }
}

export function chainArrows(kind: EnemyKind): string {
  return CHAIN_RAYS[kind].map(i => '→↘↓↙←↖↑↗'[i]).join(' ')
}
