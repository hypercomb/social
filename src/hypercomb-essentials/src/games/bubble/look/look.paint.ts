// games/bubble/look/look.paint.ts
//
// THE LOOK'S CARD PAINTERS: each part's picture, painted live into a small
// canvas with the game's own art. Nothing is stored. Every painter fits its
// picture into the box (0, 0, width, height) and never throws: a part the
// game cannot read paints the thumbnails' crossed box.

import { createBoss } from '../engine/boss.js'
import { ITEM_SIZE, TILE, WORLD_WIDTH } from '../engine/constants.js'
import type { BossState, ItemEffect, KeepsakeKind, TreatKind } from '../engine/types.js'
import { createWorld } from '../engine/world.js'
import type { PartRow } from '../parts/parts-format.js'
import { parseRound } from '../rounds/round-format.js'
import type { EnemyKind, GoalKind, ParsedRound, RoundDefinition } from '../rounds/round-format.js'
import { drawBoss } from '../art/boss-sprite.js'
import { drawClimbIcon } from '../art/climb-sprites.js'
import { drawEnemyPortrait } from '../art/enemy-sprites.js'
import { drawItem, drawItemEffectIcon, drawPassiveIcon, drawTreatIcon } from '../art/item-sprites.js'
import { paintWorldScene } from '../art/terrain-art.js'
import { drawMazeThumbnail, drawRoundThumbnail, GOAL_ICONS } from '../art/thumbnails.js'

/** A card's icon fills this share of the smaller side. */
const ICON_SHARE = 0.8

const iconSize = (width: number, height: number): number => Math.min(width, height) * ICON_SHARE

/** A boss standing where its room puts it, cut out and fitted to the card. A
 *  room the game cannot lay out paints its thumbnail instead. */
export function paintBossPortrait(ctx: CanvasRenderingContext2D, room: RoundDefinition, width: number, height: number, time: number): void {
  if (!(width > 0 && height > 0)) return
  let boss: BossState
  try {
    boss = createBoss(createWorld({ index: 0, definition: room, lap: 1, seed: 1, players: [] }))
  } catch {
    drawRoundThumbnail(ctx, room, width, height)
    return
  }
  const body = boss.body
  const scale = iconSize(width, height) / Math.max(body.w, body.h)
  ctx.save()
  ctx.translate(width / 2, height / 2)
  ctx.scale(scale, scale)
  ctx.translate(-(body.x + body.w / 2), -(body.y + body.h / 2))
  drawBoss(ctx, boss, time)
  ctx.restore()
}

/** What an item row does, as its icon. */
export function paintItemCard(ctx: CanvasRenderingContext2D, effect: ItemEffect, width: number, height: number, time: number): void {
  drawItemEffectIcon(ctx, effect, width / 2, height / 2, iconSize(width, height), time)
}

/** One hushbell stalk: `rounds` bells, every one ringing. */
export function paintHushbellStalk(ctx: CanvasRenderingContext2D, rounds: number, width: number, height: number, time: number): void {
  drawPassiveIcon(ctx, 'hushbell', rounds, rounds, width / 2, height / 2, iconSize(width, height), time)
}

/** A keepsake as the round grows it. */
export function paintKeepsake(ctx: CanvasRenderingContext2D, keepsake: KeepsakeKind, width: number, height: number, time: number): void {
  if (!(width > 0 && height > 0)) return
  const scale = iconSize(width, height) / ITEM_SIZE
  ctx.save()
  ctx.translate(width / 2, height / 2)
  ctx.scale(scale, scale)
  drawItem(ctx, {
    id: 0, kind: 'keepsake', treat: null, power: null, keepsake, passive: null, row: null, source: 'keepsake',
    large: false, value: 0, body: { x: -ITEM_SIZE / 2, y: -ITEM_SIZE / 2, w: ITEM_SIZE, h: ITEM_SIZE },
    vy: 0, grounded: true, age: 0, life: Infinity, floating: true, shielded: false,
  }, time)
  ctx.restore()
}

/** A pest, standing. */
export function paintPestCard(ctx: CanvasRenderingContext2D, kind: EnemyKind, width: number, height: number, time: number): void {
  drawEnemyPortrait(ctx, kind, width / 2, height / 2, iconSize(width, height), time)
}

/** A treat, as a ladder step or a task's points. */
export function paintTreatCard(ctx: CanvasRenderingContext2D, treat: TreatKind, width: number, height: number): void {
  drawTreatIcon(ctx, treat, width / 2, height / 2, iconSize(width, height))
}

/** A climb goal's icon, lit. */
export function paintGoalCard(ctx: CanvasRenderingContext2D, goal: GoalKind, width: number, height: number, time: number): void {
  drawClimbIcon(ctx, GOAL_ICONS[goal], width / 2, height / 2, iconSize(width, height), true, time)
}

/** A world's scene: a round of its painted as the game paints it, fitted and
 *  centred. A round the game cannot read paints the crossed box. */
export function paintWorldCard(ctx: CanvasRenderingContext2D, round: RoundDefinition, width: number, height: number): void {
  if (!(width > 0 && height > 0)) return
  let parsed: ParsedRound
  try {
    parsed = parseRound(round)
  } catch {
    drawRoundThumbnail(ctx, round, width, height)
    return
  }
  const tall = parsed.cells.length * TILE
  const scale = Math.min(width / WORLD_WIDTH, height / tall)
  ctx.save()
  ctx.translate((width - WORLD_WIDTH * scale) / 2, (height - tall * scale) / 2)
  ctx.scale(scale, scale)
  paintWorldScene(ctx, parsed)
  ctx.restore()
}

/** Paint one part's card picture into `ctx`, `width` by `height`. Rows with no
 *  picture of their own (places, sections, worlds, offers, tasks, ladders)
 *  paint nothing; their cards are words and the pictures above. */
export function paintLookCard(ctx: CanvasRenderingContext2D, row: PartRow, width: number, height: number, time: number): void {
  const part = row as { [K in PartRow['kind']]: PartRow<K> }[PartRow['kind']]
  switch (part.kind) {
    case 'round': drawRoundThumbnail(ctx, part.value, width, height); break
    case 'boss': paintBossPortrait(ctx, part.value.room, width, height, time); break
    case 'maze': drawMazeThumbnail(ctx, part.value, width, height); break
    case 'item': paintItemCard(ctx, part.value.look, width, height, time); break
    case 'keepsakes': paintKeepsake(ctx, part.value.keepsakes[0].look, width, height, time); break
    case 'ladder': paintTreatCard(ctx, part.value.large.look, width, height); break
    case 'place':
    case 'section':
    case 'world':
    case 'offer':
    case 'task':
      break
    default: {
      const unhandled: never = part
      void unhandled
    }
  }
}
