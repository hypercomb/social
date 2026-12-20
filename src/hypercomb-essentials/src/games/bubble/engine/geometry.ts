// games/bubble/engine/geometry.ts
//
// The handful of shape questions every system asks: does this box touch that
// one, does a circle touch a box, how far apart are two points. Pure helpers
// over the Box type; nothing here knows about bees or pests.

import type { Box } from './types.js'

export const boxCenterX = (box: Box): number => box.x + box.w / 2
export const boxCenterY = (box: Box): number => box.y + box.h / 2
export const boxBottom = (box: Box): number => box.y + box.h
export const boxRight = (box: Box): number => box.x + box.w

/** A box of the given size whose feet rest at (centerX, bottom). */
export function boxStandingAt(centerX: number, bottom: number, width: number, height: number): Box {
  return { x: centerX - width / 2, y: bottom - height, w: width, h: height }
}

/** Do two boxes overlap, each shrunk by `inset` on every side? */
export function boxesOverlap(a: Box, b: Box, inset = 0): boolean {
  return a.x + inset < b.x + b.w - inset
    && b.x + inset < a.x + a.w - inset
    && a.y + inset < b.y + b.h - inset
    && b.y + inset < a.y + a.h - inset
}

/** Is the point (x, y) inside the box (its edges count)? */
export function boxContainsPoint(box: Box, x: number, y: number): boolean {
  return x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h
}

/** Does a circle touch a box? */
export function circleTouchesBox(x: number, y: number, radius: number, box: Box): boolean {
  const nearestX = Math.max(box.x, Math.min(x, box.x + box.w))
  const nearestY = Math.max(box.y, Math.min(y, box.y + box.h))
  const dx = x - nearestX
  const dy = y - nearestY
  return dx * dx + dy * dy < radius * radius
}

export function distance(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay)
}

export function clamp(value: number, low: number, high: number): number {
  return value < low ? low : value > high ? high : value
}

/** Move `value` toward `target` by at most `step`. */
export function approach(value: number, target: number, step: number): number {
  if (value < target) return Math.min(target, value + step)
  return Math.max(target, value - step)
}
