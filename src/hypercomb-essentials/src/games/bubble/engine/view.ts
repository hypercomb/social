// games/bubble/engine/view.ts
//
// THE PART OF A TALL ROUND ON SCREEN. A one-screen round is all on screen, so
// its view never moves (world.viewTop stays 0). A tall round shows one
// screen's height of itself at a time and follows the bees up and down:
//
//   • the bees' middle sits VIEW_FOCUS of the way down the view, give or take
//     VIEW_SLACK, so a plain jump from a view just framed never scrolls;
//   • outside that slack the view eases after them at VIEW_FOLLOW a second,
//     and stops at the slack's near edge, so after a climb the next jump up
//     scrolls it again;
//   • however fast a bee goes (a trampoline, a flight, a fall) no bee comes
//     nearer an edge than VIEW_MARGIN; when two bees are too far apart for
//     that, the higher one stays in view;
//   • the view never shows past the round's top or floor.
//
// Only bees in play count. The game frames the view when it lays a round out
// and moves it once at the end of every step of play.

import { TILE, VIEW_FOCUS, VIEW_FOLLOW, VIEW_MARGIN, VIEW_SLACK, WORLD_HEIGHT } from './constants.js'
import { boxBottom, boxCenterY } from './geometry.js'
import type { PlayerState, World } from './types.js'

/** How far the view can move: 0 for a one-screen round. */
function travelOf(world: World): number {
  return Math.max(0, world.terrain.height - WORLD_HEIGHT)
}

/** The bees the view follows. */
function beesInPlay(world: World): PlayerState[] {
  return world.players.filter(player => player.phase === 'playing')
}

/** Where the view would sit with the bees' middle at its focus. */
function wantedTop(focus: number): number {
  return focus - WORLD_HEIGHT * VIEW_FOCUS
}

/** Keep every bee VIEW_MARGIN inside the view (the higher bee wins when they
 *  cannot both be), and the view inside the round. */
function clampTop(world: World, top: number, bees: readonly PlayerState[]): number {
  let clamped = top
  if (bees.length) {
    const lowest = Math.max(...bees.map(bee => boxBottom(bee.body)))
    const highest = Math.min(...bees.map(bee => bee.body.y))
    clamped = Math.max(clamped, lowest + VIEW_MARGIN - WORLD_HEIGHT)
    clamped = Math.min(clamped, highest - VIEW_MARGIN)
  }
  return Math.min(travelOf(world), Math.max(0, clamped))
}

/** The middle of the bees, top to bottom. */
function middleOf(bees: readonly PlayerState[]): number {
  return bees.reduce((sum, bee) => sum + boxCenterY(bee.body), 0) / bees.length
}

/** Put the view straight where it belongs, with no easing: a round just laid
 *  out. With no bee in play (the title screen) it shows the yellow bee's start. */
export function frameView(world: World): void {
  if (travelOf(world) <= 0) {
    world.viewTop = 0
    return
  }
  const bees = beesInPlay(world)
  const onBees = bees.length ? clampTop(world, wantedTop(middleOf(bees)), bees) : Number.NaN
  const start = world.round.starts[0]
  world.viewTop = Number.isFinite(onBees) ? onBees : clampTop(world, wantedTop((start.row + 0.5) * TILE), [])
}

/** One fixed step of the view following the bees in play. */
export function updateView(world: World, dt: number): void {
  if (!(dt > 0)) return
  if (travelOf(world) <= 0) {
    world.viewTop = 0
    return
  }
  const bees = beesInPlay(world)
  if (!bees.length) return
  const want = wantedTop(middleOf(bees))
  const top = world.viewTop
  // Inside the slack nothing moves; outside it the view heads for the nearer edge of the slack.
  const target = want > top + VIEW_SLACK ? want - VIEW_SLACK : want < top - VIEW_SLACK ? want + VIEW_SLACK : top
  const eased = top + (target - top) * Math.min(1, VIEW_FOLLOW * dt)
  const next = clampTop(world, eased, bees)
  // A bee that is not a number never drags the view with it.
  if (Number.isFinite(next)) world.viewTop = next
}
