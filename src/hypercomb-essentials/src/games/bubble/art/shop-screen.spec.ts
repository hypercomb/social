// games/bubble/art/shop-screen.spec.ts

import { describe, expect, it } from 'vitest'
import { SHOP_OFFERS_MAX } from '../engine/constants.js'
import type { GameReadout, PlannedItem, ShopOfferState, ShopReadout } from '../engine/types.js'
import { recordingCanvas } from './scene-kit.test.js'
import { drawShopScreen, SHOP_CARD_GAP, SHOP_CARD_HEIGHT, SHOP_CARD_TOP, SHOP_CARD_WIDTH, shopOfferAt } from './shop-screen.js'

const item = (id: string, effect: string): PlannedItem => ({ id, name: id, does: '', effect, look: effect, weight: 0 }) as PlannedItem

function shopOf(count: number, states: ShopOfferState[][] = []): ShopReadout {
  const effects = ['nectar', 'mint', 'clover', 'wax-shield', 'extra-bee', 'keepsake-hint', 'wings']
  return {
    offers: Array.from({ length: count }, (_, index) => ({
      item: item(`offer-${index}`, effects[index % effects.length]),
      price: index + 2,
      state: states[index] ?? ['open', 'open'],
    })),
    cursor: [0, count],
    ready: [false, true],
    timeLeft: 12,
  }
}

function readout(shop: ShopReadout | null, state = 'shop', players = 1): GameReadout {
  const bees = Array.from({ length: players }, (_, slot) => ({ slot, phase: 'playing' }))
  return { state, shop, players: bees, playerCount: players, honey: 7, slot: { worldName: 'Meadow' } } as unknown as GameReadout
}

/** The middle of card `index` in a row of `count` (offers and Leave). */
function cardMiddle(index: number, count: number): { x: number; y: number } {
  const width = count * SHOP_CARD_WIDTH + (count - 1) * SHOP_CARD_GAP
  return { x: (512 - width) / 2 + index * (SHOP_CARD_WIDTH + SHOP_CARD_GAP) + SHOP_CARD_WIDTH / 2, y: SHOP_CARD_TOP + SHOP_CARD_HEIGHT / 2 }
}

describe('a tap on the shop', () => {
  it('hits each card by its index and Leave by the offers\' count, at every row length', () => {
    for (let offers = 0; offers <= SHOP_OFFERS_MAX; offers++) {
      const game = readout(shopOf(offers))
      for (let index = 0; index <= offers; index++) {
        const { x, y } = cardMiddle(index, offers + 1)
        expect(shopOfferAt(game, x, y)).toBe(index)
      }
    }
  })

  it('hits a card across its whole box, and nothing in the gaps, above, below or beside the row', () => {
    const game = readout(shopOf(3))
    const { x } = cardMiddle(1, 4)
    const left = x - SHOP_CARD_WIDTH / 2
    expect(shopOfferAt(game, left, SHOP_CARD_TOP)).toBe(1)
    expect(shopOfferAt(game, left + SHOP_CARD_WIDTH - 0.01, SHOP_CARD_TOP + SHOP_CARD_HEIGHT - 0.01)).toBe(1)
    expect(shopOfferAt(game, left - SHOP_CARD_GAP / 2, SHOP_CARD_TOP + 10)).toBe(-1)
    expect(shopOfferAt(game, x, SHOP_CARD_TOP - 1)).toBe(-1)
    expect(shopOfferAt(game, x, SHOP_CARD_TOP + SHOP_CARD_HEIGHT)).toBe(-1)
    expect(shopOfferAt(game, 2, SHOP_CARD_TOP + 10)).toBe(-1)
    expect(shopOfferAt(game, Number.NaN, SHOP_CARD_TOP + 10)).toBe(-1)
  })

  it('shows six offers at most, and Leave still answers the offers\' full count', () => {
    const game = readout(shopOf(SHOP_OFFERS_MAX + 2))
    const leave = cardMiddle(SHOP_OFFERS_MAX, SHOP_OFFERS_MAX + 1)
    expect(shopOfferAt(game, leave.x, leave.y)).toBe(SHOP_OFFERS_MAX + 2)
    const last = cardMiddle(SHOP_OFFERS_MAX - 1, SHOP_OFFERS_MAX + 1)
    expect(shopOfferAt(game, last.x, last.y)).toBe(SHOP_OFFERS_MAX - 1)
  })

  it('answers -1 with no shop open', () => {
    const { x, y } = cardMiddle(0, 2)
    expect(shopOfferAt(readout(null), x, y)).toBe(-1)
    expect(shopOfferAt(readout(shopOf(1), 'playing'), x, y)).toBe(-1)
  })
})

describe('the shop screen', () => {
  it('draws the title, the jar, every card with its price, Leave and the timer, with balanced saves', () => {
    const { recording } = recordingCanvas()
    drawShopScreen(recording.ctx, readout(shopOf(SHOP_OFFERS_MAX, [['bought'], ['held'], ['dear'], ['full'], ['off']]), 'shop', 2), 1)
    const texts = recording.calls.filter(call => call.name === 'fillText').map(call => String(call.args[0]))
    expect(texts).toContain('Honey shop')
    expect(texts).toContain('Leaving Meadow')
    expect(texts).toContain('7')
    expect(texts).toContain('Leave')
    for (let index = 0; index < SHOP_OFFERS_MAX; index++) expect(texts).toContain(`${index + 2} pots`)
    for (const word of ['Bought', 'Held', 'Full', 'Off']) expect(texts).toContain(word)
    expect(recording.depth).toBe(0)
    expect(recording.underflow).toBe(false)
    expect(recording.invalidColors).toEqual([])
  })

  it('draws a too-dear price in red', () => {
    const { recording } = recordingCanvas()
    drawShopScreen(recording.ctx, readout(shopOf(1, [['dear']])), 0)
    const at = recording.calls.findIndex(call => call.name === 'fillText' && call.args[0] === '2 pots')
    const fill = recording.calls.slice(0, at).filter(call => call.name === '=fillStyle').at(-1)
    expect(fill?.args[0]).toBe('#ff5a4a')
  })

  it('draws nothing with no shop', () => {
    const { recording } = recordingCanvas()
    drawShopScreen(recording.ctx, readout(null), 0)
    expect(recording.calls).toEqual([])
  })
})
