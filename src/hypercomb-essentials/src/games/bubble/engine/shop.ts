// games/bubble/engine/shop.ts
//
// THE HONEY SHOP, between worlds: a screen, not a room. Each bee moves its
// own cursor along the offers and "Leave", buys with honey from the one jar,
// and says it is ready; the shop closes when every bee is ready or its time
// is up. Nothing here draws a random number.

import { MAX_LIVES, SHOP_TIME } from './constants.js'
import { grantExtraLife } from './scoring.js'
import type {
  ItemEffect, PerkKind, PlannedOffer, PlayerInput, PlayerState, RunState, ShopOfferState, ShopReadout, ShopState, World,
} from './types.js'
import { PERK_KINDS, SHOP_EFFECTS } from './types.js'
import { emitEvent, giveWings } from './world.js'

/** The world the bees go on to from the shop, for the keepsake map: its row
 *  id, and whether any of its keepsakes could still grow (else the map has
 *  nothing to show). */
export interface ShopNext {
  readonly world: string
  readonly showable: boolean
}

/** Each open shop's next world, kept beside it (ShopState stays as typed). */
const nextWorlds = new WeakMap<ShopState, ShopNext | null>()

/** A bee that is not in the game (out, or no bee in that slot) is ready. */
function absent(players: readonly PlayerState[], slot: number): boolean {
  const player = players.find(candidate => candidate.slot === slot)
  return !player || player.phase === 'out'
}

function isPerk(effect: ItemEffect): effect is PerkKind {
  return (PERK_KINDS as readonly string[]).includes(effect)
}

/** The shop as it opens: every cursor on the first offer, nothing bought, the
 *  bees not in the game already ready, and each bee's keys as they are now,
 *  so a key held on entry is not a press. `next` is the world the bees go on
 *  to (null: none known, so the keepsake map has nothing to show). */
export function openShop(
  offers: readonly PlannedOffer[], players: readonly PlayerState[], inputs: readonly PlayerInput[], next: ShopNext | null = null,
): ShopState {
  const shop: ShopState = {
    offers,
    cursor: [0, 0],
    bought: [[], []],
    ready: [absent(players, 0), absent(players, 1)],
    time: 0,
    prev: [inputs[0] ?? null, inputs[1] ?? null],
  }
  nextWorlds.set(shop, next)
  return shop
}

/** One step of the shop; true when it closes (every bee ready, or SHOP_TIME
 *  up). Each bee in the game moves its cursor on a fresh left or right, buys
 *  (or, on "Leave", is ready) on a fresh blow, and is ready at once on a
 *  fresh jump. A bee already ready does nothing more. */
export function stepShop(world: World, shop: ShopState, inputs: readonly PlayerInput[], dt: number): boolean {
  shop.time += dt
  for (const player of world.players) {
    const slot = player.slot
    if (player.phase === 'out') shop.ready[slot] = true
    if (shop.ready[slot]) continue
    const input = inputs[slot]
    const before = shop.prev[slot]
    if (!input) continue
    const fresh = (key: 'left' | 'right' | 'jump' | 'blow'): boolean => input[key] && !before?.[key]
    if (fresh('jump')) {
      shop.ready[slot] = true
      continue
    }
    const step = (fresh('right') ? 1 : 0) - (fresh('left') ? 1 : 0)
    if (step) shop.cursor[slot] = Math.max(0, Math.min(shop.offers.length, shop.cursor[slot] + step))
    if (fresh('blow')) {
      if (shop.cursor[slot] === shop.offers.length) shop.ready[slot] = true
      else shopBuy(world, shop, player)
    }
  }
  shop.prev = [inputs[0] ?? null, inputs[1] ?? null]
  return shop.ready.every(Boolean) || shop.time >= SHOP_TIME
}

/** What offer `index` is for this bee now: bought this visit, held (a perk it
 *  has; a keepsake map either bee bought this visit or with nothing to show; a
 *  wax shield while one waits), off (a perk it switched off), full (an extra
 *  bee at MAX_LIVES), dear (more than the jar holds), or open. */
function offerState(shop: ShopState, run: RunState, player: PlayerState | undefined, index: number): ShopOfferState {
  const offer = shop.offers[index]
  if (!offer || !player) return 'open'
  const effect = offer.item.effect
  if (shop.bought[player.slot].includes(offer.item.id)) return 'bought'
  if (!SHOP_EFFECTS.includes(effect)) return 'held'
  if (isPerk(effect)) {
    if (player.powers[effect]) return 'held'
    if (!player.settings.switches[effect]) return 'off'
  }
  if (effect === 'keepsake-hint') {
    const next = nextWorlds.get(shop) ?? null
    const boughtHere = shop.bought.some(ids => shop.offers.some(other => other.item.effect === 'keepsake-hint' && ids.includes(other.item.id)))
    if (boughtHere || !next?.showable) return 'held'
  }
  if (effect === 'wax-shield' && player.shieldNext) return 'held'
  if (effect === 'extra-bee' && player.lives >= MAX_LIVES) return 'full'
  if (offer.price > run.honey) return 'dear'
  return 'open'
}

/** A bee buys the offer under its cursor: refused (with 'buy-refused') unless
 *  the offer is open to it; otherwise the jar pays, the effect applies and
 *  'buy' is heard. */
export function shopBuy(world: World, shop: ShopState, player: PlayerState): void {
  const offer = shop.offers[shop.cursor[player.slot]]
  if (!offer) return
  const run = world.run
  if (offerState(shop, run, player, shop.cursor[player.slot]) !== 'open') {
    emitEvent(world, { type: 'buy-refused', player: player.slot, item: offer.item.id })
    return
  }
  run.honey -= offer.price
  run.honeySpent += offer.price
  shop.bought[player.slot].push(offer.item.id)
  applyEffect(world, shop, player, offer)
  emitEvent(world, {
    type: 'buy', player: player.slot, item: offer.item.id, effect: offer.item.effect, price: offer.price, jar: run.honey,
  })
}

/** What buying an effect does (D3§3.6). Only SHOP_EFFECTS are ever bought. */
function applyEffect(world: World, shop: ShopState, player: PlayerState, offer: PlannedOffer): void {
  const effect = offer.item.effect
  const source = { how: 'shop' as const, row: offer.item.id }
  switch (effect) {
    case 'nectar':
    case 'shoe':
    case 'wings':
    case 'umbrella':
    case 'clover':
    case 'mint':
    case 'thistle':
    case 'rose':
    case 'reed-pipe':
      if (effect === 'wings') giveWings(player)
      else player.powers[effect] = true
      player.perkSources[effect] = source
      break
    case 'wax-shield':
      player.shieldNext = source
      break
    case 'extra-bee':
      grantExtraLife(world, player.slot)
      break
    case 'keepsake-hint':
      world.run.hint = nextWorlds.get(shop)?.world ?? null
      break
    case 'high-jump':
    case 'thunder-flower':
    case 'dandelion':
    case 'waggle-compass':
    case 'swarm-call':
    case 'pollen-burst':
    case 'hushbell':
      break
    default: {
      const unhandled: never = effect
      throw new Error(`unknown item effect ${String(unhandled)}`)
    }
  }
}

/** What the shop screen shows: each offer's state per bee, the cursors, who
 *  is ready and the time left. */
export function shopReadout(shop: ShopState, run: RunState, players: readonly PlayerState[]): ShopReadout {
  const bee = (slot: number): PlayerState | undefined => players.find(candidate => candidate.slot === slot)
  return {
    offers: shop.offers.map((offer, index) => ({
      item: offer.item,
      price: offer.price,
      state: [offerState(shop, run, bee(0), index), offerState(shop, run, bee(1), index)],
    })),
    cursor: shop.cursor,
    ready: shop.ready,
    timeLeft: Math.max(0, SHOP_TIME - shop.time),
  }
}
