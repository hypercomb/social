// games/bubble/art/stir-seam.spec.ts
//
// THE STIR END TO END (BUILD3 §6.1, §1.161): a bee in a real game takes the
// thistle as a pickup, and the one stir reaches every reader: the engine's
// pace and naps, the popup over the bee, the buzz, the spikes on the bar and
// the tooltip's line. Losing the thistle with a life calms all of them, and a
// pest trapped while stirred keeps its short nap.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { ENEMY_SPEED, ESCAPE_TIME, INTRO_TIME, STIR_NAP_OF, STIR_PACE_OF } from '../engine/constants.js'
import { arenaRound } from '../engine/arena.test.js'
import { createEnemy, enemySpeed, trapEnemy } from '../engine/enemies.js'
import { BubbleGame } from '../engine/game.js'
import { spawnPowerUp } from '../engine/items.js'
import { killPlayer } from '../engine/player.js'
import type { BubbleState, GameEvent } from '../engine/types.js'
import { nextEntityId } from '../engine/world.js'
import { thistleStirLineText } from '../shell/perk-tooltip.js'
import { FakeAudioContext } from '../sound/fake-audio.test.js'
import { BubbleSound } from '../sound/sound-board.js'
import { BubbleEffects } from './effects.js'
import { drawScoreBar } from './hud.js'
import { STIR_VIOLET } from './palette.js'
import { recordingCanvas } from './scene-kit.test.js'

const sounds: BubbleSound[] = []

afterEach(() => {
  for (const sound of sounds.splice(0)) sound.dispose()
  vi.unstubAllGlobals()
})

const ROUND = arenaRound({
  20: '.................####.........',
  21: '.................#..#.........',
  22: '.................#..#.........',
  23: '.................#..#.........',
  24: '...1.............#a.#.........',
}, { id: 'stir-seam', name: 'stir seam' })

/** The popups the effects draw this frame. */
function popupTexts(effects: BubbleEffects): string[] {
  const { recording } = recordingCanvas()
  effects.draw(recording.ctx, 1)
  return recording.texts()
}

/** Whether the score bar paints anything in the stir's violet. */
function barWearsViolet(game: BubbleGame): boolean {
  const { recording } = recordingCanvas()
  drawScoreBar(recording.ctx, game, 0, 1.5, null)
  return recording.named('=fillStyle').some(call => call.args[0] === STIR_VIOLET)
}

describe('the stir end to end', () => {
  it('a thistle taken in play stirs the pests, the popup, the buzz, the bar and the tooltip, and losing it calms them', () => {
    vi.stubGlobal('AudioContext', FakeAudioContext)
    FakeAudioContext.made.length = 0
    const sound = new BubbleSound()
    sounds.push(sound)
    sound.unlock()
    const [audio] = FakeAudioContext.made
    const effects = new BubbleEffects()
    const events: GameEvent[] = []
    const game = new BubbleGame({ rounds: [ROUND, { ...ROUND, id: 'next' }], seed: 7 })
    const step = (frames: number): GameEvent[] => {
      const fresh: GameEvent[] = []
      for (let i = 0; i < frames; i++) {
        game.step([])
        fresh.push(...game.drainEvents())
      }
      events.push(...fresh)
      effects.handle(fresh)
      effects.anchor(game.players)
      sound.handle(fresh)
      return fresh
    }
    game.start(1)
    step(Math.ceil(INTRO_TIME * 60) + 2)
    expect(game.state).toBe('playing')
    const bee = game.players[0]
    const world = game.world
    // Calm: no stir, no violet on the bar.
    expect(game.stir).toBe(0)
    expect(barWearsViolet(game)).toBe(false)

    // The thistle grows and the bee is standing on it: the pickup takes it.
    const item = spawnPowerUp(world, { kind: 'thistle' })
    expect(item).not.toBeNull()
    if (!item) return
    item.body = { ...item.body, x: bee.body.x, y: bee.body.y + bee.body.h - item.body.h }
    const tonesBefore = audio.oscillators.length
    step(3)
    expect(events.some(event => event.type === 'collect' && event.item === 'thistle')).toBe(true)
    expect(bee.powers.thistle).toBe(true)
    expect(events.filter(event => event.type === 'stir')).toEqual([{ type: 'stir', stage: 1, from: 0 }])
    expect(game.stir).toBe(1)
    // The engine: the pests walk faster, and a pest trapped now naps shorter.
    const ant = createEnemy(world, 'ant', 200, 400, 1, { entering: false })
    expect(enemySpeed(world, ant)).toBe(ENEMY_SPEED.ant * STIR_PACE_OF[1])
    world.enemies.push(ant)
    const bubble: BubbleState = {
      id: nextEntityId(world), x: 200, y: 390, vx: 0, vy: 0, phase: 'shot', phaseTime: 0, age: 0, life: 99,
      owner: 0, cargo: { type: 'empty' }, trapped: 0, chainId: 0, poppedBy: -1, popDelay: 0,
      escapeAt: ESCAPE_TIME, shotSpeed: 0, shotTime: 0, shotAngle: 0, bossShot: false, squash: 0, rising: false, trapHold: 1,
    }
    world.bubbles.push(bubble)
    trapEnemy(world, ant, bubble)
    expect(bubble.escapeAt).toBe(ESCAPE_TIME * STIR_NAP_OF[1])
    // Seen and heard: the popup over the bee, the buzz, the spikes, the tooltip line.
    expect(popupTexts(effects)).toContain('Pests stir!')
    expect(audio.oscillators.length).toBeGreaterThan(tonesBefore)
    expect(barWearsViolet(game)).toBe(true)
    expect(thistleStirLineText(game.stir)).toBe('While you hold it, pests move 10% faster and wake 15% sooner')

    // The bee loses a life and its thistle with it: the pests calm.
    bee.invulnerable = 0
    bee.shield = 0
    killPlayer(world, bee)
    step(2)
    expect(events.filter(event => event.type === 'stir')).toEqual([
      { type: 'stir', stage: 1, from: 0 },
      { type: 'stir', stage: 0, from: 1 },
    ])
    expect(game.stir).toBe(0)
    expect(popupTexts(effects)).toContain('Pests calm')
    expect(popupTexts(effects)).not.toContain('Pests stir!')
    expect(barWearsViolet(game)).toBe(false)
    expect(enemySpeed(world, ant)).toBe(ENEMY_SPEED.ant)
    // The pest trapped while stirred keeps its short nap.
    expect(bubble.escapeAt).toBe(ESCAPE_TIME * STIR_NAP_OF[1])
  })
})
