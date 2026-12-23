// games/bubble/art/shop-screen.ts
//
// THE HONEY SHOP between worlds, drawn in frame units in place of the play
// area (the score bar still shows above it): a dim honeycomb backdrop; the
// title, the leaving world's name and the jar; a row of up to six cards and
// "Leave" at its end; each bee's cursor as a ring in its colour; what each
// bee bought this visit under its side; and a thin timer bar at the bottom.
// A card shows its item's icon, name and price in pots. Bought has a tick;
// held, full and off are dimmed with a word; too dear shows its price in red.
// With two bees each card shows the yellow bee's state, and a refusal that
// differs for the blue bee is written under the card. The words are English,
// like the rest of the game's canvas text.
//
// `shopOfferAt` answers the same boxes the cards are drawn in, so a tap
// lands where the player sees the card.

import { HUD_HEIGHT, SCREEN_WIDTH, SHOP_OFFERS_MAX, SHOP_TIME, WORLD_HEIGHT } from '../engine/constants.js'
import type { GameReadout, PlayerSlot, ShopOfferState, ShopOfferView } from '../engine/types.js'
import { drawHoneyPot } from './hud.js'
import { drawItemEffectIcon } from './item-sprites.js'
import { BEE_TEXT_COLORS, drawSceneText, SCENE_INK, sceneFont } from './palette.js'

/** The row of cards: up to SHOP_OFFERS_MAX offers and Leave, centred. */
export const SHOP_CARD_WIDTH = 60
export const SHOP_CARD_HEIGHT = 96
export const SHOP_CARD_GAP = 8
export const SHOP_CARD_TOP = HUD_HEIGHT + 120

const HONEY = '#ffd84a'
const CARD_FACE = '#fff6de'
const CARD_EDGE = '#6b4518'
const DEAR_RED = '#ff5a4a'
const BACKDROP = 'rgba(20, 12, 4, 0.88)'
const COMB_LINE = 'rgba(255, 200, 80, 0.08)'
const COMB_SIZE = 18
const ICON_SIZE = 26
const CURSOR_REACH = 5
const TIMER_HEIGHT = 4
const TIMER_INSET = 24

/** The word a dimmed card wears. */
const STATE_WORDS: Readonly<Record<ShopOfferState, string>> = {
  open: '',
  bought: 'Bought',
  held: 'Held',
  full: 'Full',
  dear: '',
  off: 'Off',
}

/** The left edge of card `index` in a row of `count` cards. */
function cardLeft(index: number, count: number): number {
  const width = count * SHOP_CARD_WIDTH + (count - 1) * SHOP_CARD_GAP
  return (SCREEN_WIDTH - width) / 2 + index * (SHOP_CARD_WIDTH + SHOP_CARD_GAP)
}

/** The cards in a row: the offers, at most SHOP_OFFERS_MAX, then Leave. */
function cardCount(offers: readonly ShopOfferView[]): number {
  return Math.min(SHOP_OFFERS_MAX, offers.length) + 1
}

/** The offer under a point in frame units: its index, the offers' count for
 *  "Leave", or -1 for none. */
export function shopOfferAt(game: GameReadout, x: number, y: number): number {
  const shop = game.state === 'shop' ? game.shop : null
  if (!shop || !Number.isFinite(x) || !Number.isFinite(y)) return -1
  if (y < SHOP_CARD_TOP || y >= SHOP_CARD_TOP + SHOP_CARD_HEIGHT) return -1
  const shown = Math.min(SHOP_OFFERS_MAX, shop.offers.length)
  const count = cardCount(shop.offers)
  for (let index = 0; index < count; index++) {
    const left = cardLeft(index, count)
    if (x >= left && x < left + SHOP_CARD_WIDTH) return index === shown ? shop.offers.length : index
  }
  return -1
}

/** The shop over the play area (frame units). */
export function drawShopScreen(ctx: CanvasRenderingContext2D, game: GameReadout, time: number): void {
  const shop = game.shop
  if (!shop) return
  ctx.save()
  drawBackdrop(ctx)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const middle = SCREEN_WIDTH / 2
  ctx.font = sceneFont(20)
  drawSceneText(ctx, 'Honey shop', middle, HUD_HEIGHT + 28, HONEY, SCENE_INK, 3)
  const leaving = game.slot?.worldName ?? ''
  if (leaving) {
    ctx.font = sceneFont(10)
    drawSceneText(ctx, `Leaving ${leaving}`, middle, HUD_HEIGHT + 50, '#e8e0ff', SCENE_INK, 2)
  }
  drawHoneyPot(ctx, middle - 18, HUD_HEIGHT + 78, 18, time)
  ctx.font = sceneFont(14)
  ctx.textAlign = 'left'
  drawSceneText(ctx, String(game.honey), middle - 4, HUD_HEIGHT + 79, HONEY, SCENE_INK, 3)
  ctx.textAlign = 'center'

  const bees = game.players.filter(player => player.phase !== 'out').map(player => player.slot)
  const shown = Math.min(SHOP_OFFERS_MAX, shop.offers.length)
  const count = cardCount(shop.offers)
  for (let index = 0; index < shown; index++) drawCard(ctx, shop.offers[index], cardLeft(index, count), bees, time)
  drawLeave(ctx, cardLeft(shown, count), shop.ready)
  for (const slot of bees) {
    const at = Math.min(shown, Math.max(0, shop.cursor[slot]))
    drawCursor(ctx, cardLeft(at, count), slot, bees.length)
  }
  drawPurchases(ctx, game)
  const share = Math.max(0, Math.min(1, shop.timeLeft / SHOP_TIME))
  const barTop = HUD_HEIGHT + WORLD_HEIGHT - TIMER_INSET
  const barWidth = SCREEN_WIDTH - 2 * TIMER_INSET
  ctx.fillStyle = 'rgba(255, 255, 255, 0.15)'
  ctx.fillRect(TIMER_INSET, barTop, barWidth, TIMER_HEIGHT)
  ctx.fillStyle = HONEY
  ctx.fillRect(TIMER_INSET, barTop, barWidth * share, TIMER_HEIGHT)
  ctx.restore()
}

/** The dim backdrop with a faint honeycomb over it. */
function drawBackdrop(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = BACKDROP
  ctx.fillRect(0, HUD_HEIGHT, SCREEN_WIDTH, WORLD_HEIGHT)
  ctx.strokeStyle = COMB_LINE
  ctx.lineWidth = 1
  ctx.beginPath()
  const across = COMB_SIZE * Math.sqrt(3)
  for (let row = 0; row * COMB_SIZE * 1.5 < WORLD_HEIGHT + COMB_SIZE; row++) {
    const y = HUD_HEIGHT + row * COMB_SIZE * 1.5
    for (let column = -1; column * across < SCREEN_WIDTH + across; column++) {
      const x = column * across + (row % 2 === 1 ? across / 2 : 0)
      for (let corner = 0; corner <= 6; corner++) {
        const angle = Math.PI / 6 + (corner * Math.PI) / 3
        const px = x + COMB_SIZE * Math.cos(angle)
        const py = y + COMB_SIZE * Math.sin(angle)
        if (corner === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
    }
  }
  ctx.stroke()
}

function drawCardFace(ctx: CanvasRenderingContext2D, left: number, alpha: number): void {
  ctx.globalAlpha = alpha
  ctx.fillStyle = CARD_FACE
  ctx.fillRect(left, SHOP_CARD_TOP, SHOP_CARD_WIDTH, SHOP_CARD_HEIGHT)
  ctx.strokeStyle = CARD_EDGE
  ctx.lineWidth = 2
  ctx.strokeRect(left + 1, SHOP_CARD_TOP + 1, SHOP_CARD_WIDTH - 2, SHOP_CARD_HEIGHT - 2)
}

function drawCard(ctx: CanvasRenderingContext2D, offer: ShopOfferView, left: number, bees: readonly PlayerSlot[], time: number): void {
  const first = bees[0] ?? 0
  const state = offer.state[first] ?? 'open'
  const dimmed = state === 'held' || state === 'full' || state === 'off'
  const middle = left + SHOP_CARD_WIDTH / 2
  ctx.save()
  drawCardFace(ctx, left, dimmed ? 0.45 : 1)
  drawItemEffectIcon(ctx, offer.item.effect, middle, SHOP_CARD_TOP + 24, ICON_SIZE, time)
  ctx.font = sceneFont(8)
  ctx.fillStyle = SCENE_INK
  ctx.fillText(fitName(offer.item.name), middle, SHOP_CARD_TOP + 50)
  ctx.font = sceneFont(11)
  const price = `${offer.price} pots`
  drawSceneText(ctx, price, middle, SHOP_CARD_TOP + 66, state === 'dear' ? DEAR_RED : HONEY, SCENE_INK, 2)
  ctx.globalAlpha = 1
  const word = STATE_WORDS[state]
  if (state === 'bought') drawTick(ctx, left + SHOP_CARD_WIDTH - 10, SHOP_CARD_TOP + 10)
  if (word) {
    ctx.font = sceneFont(9)
    drawSceneText(ctx, word, middle, SHOP_CARD_TOP + 84, '#ffffff', SCENE_INK, 2)
  }
  // The blue bee's answer, when it differs from the yellow bee's.
  const second = bees[1]
  const other = second === undefined ? undefined : offer.state[second]
  if (second !== undefined && other !== undefined && other !== state) {
    ctx.font = sceneFont(7)
    const text = other === 'dear' ? 'too dear' : STATE_WORDS[other] || 'open'
    drawSceneText(ctx, text, middle, SHOP_CARD_TOP + SHOP_CARD_HEIGHT + 8, BEE_TEXT_COLORS[second], SCENE_INK, 2)
  }
  ctx.restore()
}

function drawLeave(ctx: CanvasRenderingContext2D, left: number, ready: readonly [boolean, boolean]): void {
  ctx.save()
  drawCardFace(ctx, left, 0.8)
  ctx.font = sceneFont(12)
  ctx.fillStyle = SCENE_INK
  ctx.fillText('Leave', left + SHOP_CARD_WIDTH / 2, SHOP_CARD_TOP + SHOP_CARD_HEIGHT / 2)
  ctx.globalAlpha = 1
  for (const slot of [0, 1] as const) {
    if (!ready[slot]) continue
    drawTick(ctx, left + 12 + slot * (SHOP_CARD_WIDTH - 24), SHOP_CARD_TOP + SHOP_CARD_HEIGHT - 14, BEE_TEXT_COLORS[slot])
  }
  ctx.restore()
}

function drawTick(ctx: CanvasRenderingContext2D, x: number, y: number, colour = '#3aa655'): void {
  ctx.beginPath()
  ctx.moveTo(x - 5, y)
  ctx.lineTo(x - 1, y + 4)
  ctx.lineTo(x + 6, y - 5)
  ctx.lineCap = 'round'
  ctx.lineWidth = 4
  ctx.strokeStyle = SCENE_INK
  ctx.stroke()
  ctx.lineWidth = 2
  ctx.strokeStyle = colour
  ctx.stroke()
}

/** A bee's cursor: a ring in its colour round the card, the second bee's a little outside the first's. */
function drawCursor(ctx: CanvasRenderingContext2D, left: number, slot: PlayerSlot, bees: number): void {
  const reach = CURSOR_REACH + (bees > 1 ? slot * 3 : 0)
  ctx.save()
  ctx.lineWidth = 4
  ctx.strokeStyle = SCENE_INK
  ctx.strokeRect(left - reach, SHOP_CARD_TOP - reach, SHOP_CARD_WIDTH + 2 * reach, SHOP_CARD_HEIGHT + 2 * reach)
  ctx.lineWidth = 2
  ctx.strokeStyle = BEE_TEXT_COLORS[slot]
  ctx.strokeRect(left - reach, SHOP_CARD_TOP - reach, SHOP_CARD_WIDTH + 2 * reach, SHOP_CARD_HEIGHT + 2 * reach)
  ctx.restore()
}

/** Under each bee's side, what it bought this visit. */
function drawPurchases(ctx: CanvasRenderingContext2D, game: GameReadout): void {
  const shop = game.shop
  if (!shop) return
  ctx.save()
  ctx.font = sceneFont(9)
  const top = SHOP_CARD_TOP + SHOP_CARD_HEIGHT + 34
  for (const player of game.players) {
    const bought = shop.offers.filter(offer => offer.state[player.slot] === 'bought').map(offer => offer.item.name)
    if (!bought.length) continue
    const x = player.slot === 0 ? SCREEN_WIDTH / 4 : (SCREEN_WIDTH * 3) / 4
    ctx.textAlign = 'center'
    drawSceneText(ctx, 'Bought', x, top, BEE_TEXT_COLORS[player.slot], SCENE_INK, 2)
    bought.forEach((name, line) => drawSceneText(ctx, name, x, top + 14 * (line + 1), '#e8e0ff', SCENE_INK, 2))
  }
  ctx.restore()
}

/** A name short enough for a card. */
function fitName(name: string): string {
  return name.length > 12 ? `${name.slice(0, 11)}…` : name
}
