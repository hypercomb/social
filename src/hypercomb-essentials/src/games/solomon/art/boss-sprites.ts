// games/solomon/art/boss-sprites.ts
//
// The Tower's five bosses, one at the top of each world. A plain square
// until they are drawn.

/** What a boss's picture is filled with until its painter is written. */
const BOSS_PORTRAIT_STUB = '#9c5a4a'

/** A boss in one of its looks, filling a `size` square: the look view's picture. */
export function drawBossPortrait(ctx: CanvasRenderingContext2D, _look: string, size: number, _time: number): void {
  ctx.fillStyle = BOSS_PORTRAIT_STUB
  ctx.fillRect(0, 0, size, size)
}
