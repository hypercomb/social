// games/bubble/look/look.paint.spec.ts
//
// The card painters paint each part inside its box with the game's own art,
// keep every save matched, and never throw on a part the game cannot read.

import { describe, expect, it } from 'vitest'
import { RecordingContext } from '../art/scene-kit.test.js'
import { arenaRound } from '../engine/arena.test.js'
import { ITEM_EFFECTS } from '../engine/types.js'
import { CAMPAIGN } from '../rounds/campaign.js'
import { ENEMY_KINDS, GOAL_KINDS } from '../rounds/round-format.js'
import {
  paintBossPortrait, paintGoalCard, paintHushbellStalk, paintItemCard, paintKeepsake, paintLookCard, paintPestCard, paintTreatCard, paintWorldCard,
} from './look.paint.js'

function context(): RecordingContext {
  return new RecordingContext({ width: 128, height: 128 })
}
function balanced(paint: (ctx: CanvasRenderingContext2D) => void): RecordingContext {
  const rec = context()
  expect(() => paint(rec.ctx)).not.toThrow()
  expect(rec.depth).toBe(0)
  expect(rec.underflow).toBe(false)
  return rec
}

describe('the look\'s card painters', () => {
  it('paint every item effect, pest, goal and hushbell stalk, matched and drawing something', () => {
    for (const effect of ITEM_EFFECTS) expect(balanced(ctx => paintItemCard(ctx, effect, 32, 32, 0)).calls.length, effect).toBeGreaterThan(0)
    for (const kind of ENEMY_KINDS) expect(balanced(ctx => paintPestCard(ctx, kind, 32, 32, 0)).calls.length, kind).toBeGreaterThan(0)
    for (const goal of GOAL_KINDS) expect(balanced(ctx => paintGoalCard(ctx, goal, 32, 32, 0)).calls.length, goal).toBeGreaterThan(0)
    for (const rounds of [1, 3, 5]) expect(balanced(ctx => paintHushbellStalk(ctx, rounds, 32, 32, 0)).calls.length).toBeGreaterThan(0)
    expect(balanced(ctx => paintTreatCard(ctx, 'berry', 16, 16)).calls.length).toBeGreaterThan(0)
    expect(balanced(ctx => paintKeepsake(ctx, 'buttercup-locket', 16, 16, 0)).calls.length).toBeGreaterThan(0)
  })

  it('paint a boss from its room, and a room the game cannot lay out as its thumbnail', () => {
    const rooms = CAMPAIGN.filter(round => round.kind === 'boss')
    for (const room of rooms) expect(balanced(ctx => paintBossPortrait(ctx, room, 64, 64, 0)).calls.length, room.id).toBeGreaterThan(0)
    const broken = { ...arenaRound(), id: 'broken', kind: 'boss' as const, map: ['#'] }
    expect(balanced(ctx => paintBossPortrait(ctx, broken, 64, 64, 0)).calls.length).toBeGreaterThan(0)
  })

  it('paint a world\'s scene fitted to the card, and a round row through paintLookCard', () => {
    const round = arenaRound()
    expect(balanced(ctx => paintWorldCard(ctx, round, 128, 64)).calls.length).toBeGreaterThan(0)
    expect(balanced(ctx => paintLookCard(ctx, { kind: 'round', sig: '', text: '', id: round.id, value: round }, 64, 52, 0)).calls.length).toBeGreaterThan(0)
    expect(balanced(ctx => paintLookCard(ctx, { kind: 'offer', sig: '', text: '', id: '', value: { item: 'x', price: 1, world: 'any' } }, 64, 52, 0)).calls).toEqual([])
  })
})
