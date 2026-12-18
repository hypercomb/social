// games/bubble/engine/interactions.ts
//
// WHO TOUCHED WHAT, once per step, after everything has moved. The order is
// the rules' order: a shot catches a pest before that pest can touch a bee;
// a bee bursts, pushes or bounces on bubbles before pests reach it; a bee's
// stinger, sparks and floods sweep pests; hazards come last.

import {
  BOUNCE_PUSH, BUBBLE_BOUNCE_SPEED, BUBBLE_RADIUS, BUBBLE_SHOVE_SPEED, BUBBLE_TOUCH_INSET, CHASER_HIT_INSET,
  CHASER_RADIUS, FLOOD_REACH_HEIGHT, FLOOD_REACH_WIDTH, HIT_INSET, PROJECTILE_HIT_INSET, SHOT_AT_BEES, STEP, SWARM_BOSS_SOAK,
} from './constants.js'
import { bossCanHurt, bossHazards, bossTargets, damageBoss } from './boss.js'
import { popBubble, rewardChain, shoveBubble } from './bubbles.js'
import { chaserCanHurt } from './chaser.js'
import { defeatEnemy, enemyCanHurt, enemyIsTrappable, trapEnemy } from './enemies.js'
import { boxCenterX, boxCenterY, boxContainsPoint, boxesOverlap, circleTouchesBox } from './geometry.js'
import { collectItem } from './items.js'
import { killPlayer, playerCanBeHurt, webPlayer } from './player.js'
import { swarmStrip } from './projectiles.js'
import type { Box, PlayerState, ProjectileState, SwarmSweep, World } from './types.js'
import { emitEvent, pestSweepable, startChain } from './world.js'

export function resolveInteractions(world: World): void {
  catchWithShots(world)
  touchBubbles(world)
  touchPests(world)
  collectItems(world)
  hitWithProjectiles(world)
  sweepWithFloods(world)
  for (const swarm of world.swarms) sweepWithSwarm(world, swarm)
  world.swarms = world.swarms.filter(swarm => !swarm.spent)
  touchHazards(world)
  world.projectiles = world.projectiles.filter(projectile => !projectile.spent)
}

function playing(world: World): PlayerState[] {
  return world.players.filter(player => player.phase === 'playing')
}

/** Can anything hurt this bee now? Never during a flourish's hold or its
 *  ease out (§1.194). */
function beeCanBeHurt(world: World, player: PlayerState): boolean {
  return playerCanBeHurt(player) && world.flourish === null && !(world.flourishOut > 0)
}

/** An empty shot catches the first pest it touches; a boss-round bubble that
 *  reaches the boss (its body or a part) bursts on it, one hit however many
 *  it touches. One a chain has reached bursts in that chain, so the chain
 *  still goes on past it. */
function catchWithShots(world: World): void {
  const boss = world.boss
  for (const bubble of world.bubbles) {
    if (bubble.phase === 'popping' || bubble.rising || bubble.cargo.type !== 'empty') continue
    if (bubble.bossShot && boss && bossCanHurt(boss)
      && [...bossTargets(boss)].some(target => circleTouchesBox(bubble.x, bubble.y, BUBBLE_RADIUS, target))) {
      damageBoss(world, bubble.owner, bubble.x, bubble.y)
      const waiting = bubble.popDelay > 0
      popBubble(world, bubble, waiting ? bubble.chainId : 0, waiting ? bubble.poppedBy : -1)
      continue
    }
    if (bubble.phase !== 'shot') continue
    for (const enemy of world.enemies) {
      if (!enemyIsTrappable(enemy)) continue
      if (!circleTouchesBox(bubble.x, bubble.y, BUBBLE_RADIUS, enemy.body)) continue
      // Only the lowered horn is armoured. A shot from behind still works.
      if (enemy.kind === 'beetle' && enemy.phase === 'active' && enemy.action === 'charge'
        && bubble.vx * enemy.facing < 0 && (bubble.x - boxCenterX(enemy.body)) * enemy.facing >= 0) {
        popBubble(world, bubble, bubble.chainId, bubble.poppedBy)
        break
      }
      trapEnemy(world, enemy, bubble)
      break
    }
  }
}

/** A bee touching a floating bubble bursts it, or bounces off it when falling
 *  onto it with jump held (gliding too). A bee on its way up (flying too)
 *  slips through the near part of a bubble and bursts it only once the
 *  bubble's middle is inside the bee, so a jump up into a bubble or past its
 *  side can carry the bee out on top of it. A bubble touched from the side is
 *  pushed away from the bee and bursts by the same rule: a walking bee pushes
 *  it a little way first, and one that drifts into a bee standing still bumps
 *  away. A bounce has no high-jump lift. Everything one bee bursts in a step
 *  is one chain. */
function touchBubbles(world: World): void {
  for (const player of playing(world)) {
    let chainId = 0
    for (const bubble of world.bubbles) {
      if (bubble.phase !== 'float' || bubble.rising || bubble.popDelay > 0) continue
      if (!circleTouchesBox(bubble.x, bubble.y, BUBBLE_RADIUS - BUBBLE_TOUCH_INSET, player.body)) continue
      if (player.vy < 0 && !boxContainsPoint(player.body, bubble.x, bubble.y)) continue
      const feet = player.body.y + player.body.h
      if (player.heldJump && player.vy > 0 && feet <= bubble.y) {
        player.vy = -BUBBLE_BOUNCE_SPEED
        player.grounded = false
        player.jumpHeld = -1
        bubble.squash = 1
        bubble.vy = BOUNCE_PUSH
        emitEvent(world, { type: 'bounce', player: player.slot, x: bubble.x, y: bubble.y - BUBBLE_RADIUS })
        continue
      }
      if (touchesSide(player.body, bubble.x, bubble.y)) {
        // Shove only by the speed the bubble still lacks away from the bee: a
        // bubble a current already carries away moves off no faster than a
        // shove in all, so a walking bee always catches up and bursts it.
        const away = bubble.x < boxCenterX(player.body) ? -1 : 1
        const drift = Math.max(0, away * bubble.vx)
        shoveBubble(world, bubble, away * Math.max(0, BUBBLE_SHOVE_SPEED - drift) * STEP)
        continue
      }
      if (!chainId) chainId = startChain(world)
      popBubble(world, bubble, chainId, player.slot)
    }
  }
}

/** Is a bubble's middle level with a bee's body but outside it: a touch from the side? */
function touchesSide(body: Box, x: number, y: number): boolean {
  return y >= body.y && y <= body.y + body.h && !boxContainsPoint(body, x, y)
}

/** Active pests hurt a bee (the wax shield defeats them instead); a stunned
 *  pest touched is defeated in the chain its pollen came from. */
function touchPests(world: World): void {
  for (const player of playing(world)) {
    for (const enemy of world.enemies) {
      if (player.phase !== 'playing') break
      if (!boxesOverlap(player.body, enemy.body, HIT_INSET)) continue
      if (enemy.phase === 'stunned') {
        rewardChain(world, defeatEnemy(world, enemy, enemy.stunChain, player.slot, boxCenterX(player.body), true))
      } else if (enemyCanHurt(enemy)) {
        if (player.shield > 0) defeatEnemy(world, enemy, startChain(world), player.slot, boxCenterX(player.body), true)
        else if (beeCanBeHurt(world, player)) killPlayer(world, player)
      }
    }
  }
}

function collectItems(world: World): void {
  for (const player of playing(world)) {
    for (const item of [...world.items]) {
      if (boxesOverlap(player.body, item.body)) collectItem(world, player, item)
    }
  }
}

/** What is shot at bees (SHOT_AT_BEES: stingers, scales, webs) hurts them, the
 *  wax shield stops it. A web never kills: it webs a bee that can be hurt
 *  (webPlayer) and is spent, and passes a bee that cannot. A bee's own stinger and
 *  sparks never hurt a bee: they defeat every pest they cross (a powered
 *  defeat) and burst on the boss, one hit however many of its parts they
 *  touch. An aimed stinger also bursts every sleeping pest's bubble it touches. */
function hitWithProjectiles(world: World): void {
  for (const projectile of world.projectiles) {
    if (projectile.spent) continue
    if (!SHOT_AT_BEES[projectile.kind]) {
      for (const enemy of world.enemies) {
        if (!pestSweepable(enemy) || !boxesOverlap(projectile.body, enemy.body)) continue
        rewardChain(world, defeatEnemy(world, enemy, projectile.chainId, projectile.owner, boxCenterX(projectile.body), true))
        if (projectile.kind === 'bee-stinger') {
          emitEvent(world, { type: 'stinger-hit', player: projectile.owner, target: 'pest', x: boxCenterX(enemy.body), y: boxCenterY(enemy.body) })
        }
        // A pollen shot is spent on the first pest it beats (§1.182).
        if (projectile.kind === 'pollen') {
          projectile.spent = true
          break
        }
      }
      if (projectile.spent) continue
      if (projectile.kind === 'bee-stinger' && projectile.aim) burstSleepers(world, projectile)
      const boss = world.boss
      if (boss && bossCanHurt(boss)) {
        for (const target of [...bossTargets(boss)]) {
          if (!boxesOverlap(projectile.body, target)) continue
          damageBoss(world, projectile.owner, boxCenterX(projectile.body), projectile.body.y)
          projectile.spent = true
          break
        }
      }
      continue
    }
    for (const player of playing(world)) {
      if (!boxesOverlap(player.body, projectile.body, PROJECTILE_HIT_INSET)) continue
      if (player.shield > 0) projectile.spent = true
      else if (beeCanBeHurt(world, player)) {
        if (projectile.kind === 'web') webPlayer(world, player)
        else killPlayer(world, player)
        projectile.spent = true
      }
      if (projectile.spent) break
    }
  }
}

/** An aimed stinger bursts every bubble it touches that holds a pest, is not
 *  bursting and is not already waiting in a chain, in the stinger's chain. */
function burstSleepers(world: World, projectile: ProjectileState): void {
  for (const bubble of [...world.bubbles]) {
    if (bubble.cargo.type !== 'enemy' || bubble.phase === 'popping' || bubble.popDelay !== 0) continue
    if (!circleTouchesBox(bubble.x, bubble.y, BUBBLE_RADIUS, projectile.body)) continue
    popBubble(world, bubble, projectile.chainId, projectile.owner)
  }
}

/** The honey sweeps up every pest its body touches. */
function sweepWithFloods(world: World): void {
  for (const flood of world.floods) {
    for (const enemy of world.enemies) {
      if (!pestSweepable(enemy)) continue
      const point = flood.trail.find(spot => boxesOverlap(enemy.body, floodReach(spot.x, spot.y)))
      if (!point) continue
      rewardChain(world, defeatEnemy(world, enemy, flood.chainId, flood.owner, point.x, true))
    }
  }
}

/** A swarm call's swarm sweeps the strip it crossed on its last move
 *  (projectiles.moveSwarm): every free pest (active or stunned) and every
 *  trapped one in it is defeated by the swarm's bee without a pop, one link
 *  each of its chain (a trapped one leaves its bubble empty, so the bubble
 *  frees nothing). A wandering boss with any part in the strip takes
 *  SWARM_BOSS_SOAK hits, once per swarm. */
export function sweepWithSwarm(world: World, swarm: SwarmSweep): void {
  const strip = swarmStrip(world, swarm)
  if (strip.w <= 0) return
  for (const enemy of world.enemies) {
    if (pestSweepable(enemy)) {
      if (!boxesOverlap(strip, enemy.body)) continue
    } else if (enemy.phase === 'trapped') {
      const bubble = world.bubbles.find(candidate => candidate.id === enemy.bubbleId)
      const inside = bubble && bubble.cargo.type === 'enemy' && bubble.cargo.enemyId === enemy.id ? bubble : undefined
      if (inside ? !circleTouchesBox(inside.x, inside.y, BUBBLE_RADIUS, strip) : !boxesOverlap(strip, enemy.body)) continue
      if (inside) inside.cargo = { type: 'empty' }
    } else continue
    rewardChain(world, defeatEnemy(world, enemy, swarm.chainId, swarm.owner, boxCenterX(enemy.body) - swarm.direction, true))
  }
  const boss = world.boss
  if (swarm.soaked || !boss || !boss.wandering || !bossCanHurt(boss)) return
  if (!bossTargets(boss).some(target => boxesOverlap(strip, target))) return
  swarm.soaked = true
  for (let hit = 0; hit < SWARM_BOSS_SOAK; hit++) damageBoss(world, swarm.owner, boxCenterX(boss.body), boss.body.y)
}

function floodReach(x: number, y: number): Box {
  return { x: x - FLOOD_REACH_WIDTH / 2, y: y - FLOOD_REACH_HEIGHT, w: FLOOD_REACH_WIDTH, h: FLOOD_REACH_HEIGHT }
}

/** The smoke and the boss (its body, parts and strike, each with its own inset) hurt a bee they touch. */
function touchHazards(world: World): void {
  for (const player of playing(world)) {
    if (!beeCanBeHurt(world, player)) continue
    const smoke = world.chasers.some(chaser => chaserCanHurt(chaser)
      && circleTouchesBox(chaser.x, chaser.y, CHASER_RADIUS - CHASER_HIT_INSET, player.body))
    const boss = world.boss
    const struck = !!boss && bossCanHurt(boss)
      && bossHazards(boss).some(hazard => boxesOverlap(player.body, hazard.box, hazard.inset))
    if (smoke || struck) killPlayer(world, player)
  }
}
