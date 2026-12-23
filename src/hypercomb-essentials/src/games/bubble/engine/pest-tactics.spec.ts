import { describe, expect, it } from 'vitest'
import { arenaWorld } from './arena.test.js'
import { blowBubble, popBubble } from './bubbles.js'
import { createEnemy, trapEnemy } from './enemies.js'
import { resolveInteractions } from './interactions.js'
import { defeatScore } from './items.js'
import { hasOpening, OPENING_POINTS } from './pest-tactics.js'
import { startChain } from './world.js'

describe('garden openings', () => {
  it('the charging horn breaks an incoming shot, leaving the rear exposed', () => {
    for (const front of [true, false]) {
      const { world, players: [bee] } = arenaWorld()
      const enemy = createEnemy(world, 'beetle', 300, 300, 1, { entering: false })
      enemy.action = 'charge'
      const shot = blowBubble(world, bee)
      shot.x = 300 + (front ? 15 : -15)
      shot.y = 290
      shot.vx = front ? -150 : 150
      resolveInteractions(world)
      expect(shot.phase).toBe(front ? 'popping' : 'float')
      expect(enemy.phase).toBe(front ? 'active' : 'trapped')
    }
  })

  it('a timed beetle reaches sideways, ordinary catches only reach close neighbours', () => {
    for (const timed of [true, false]) {
      const { world, players: [bee] } = arenaWorld()
      const enemy = createEnemy(world, 'beetle', 300, 300, 1, { entering: false })
      enemy.action = timed ? 'rest' : 'walk'
      const source = blowBubble(world, bee)
      source.x = 300
      source.y = 300
      trapEnemy(world, enemy, source)
      expect(bee.score).toBe(0)
      const others = [[350, 300], [300, 250], [300, 327]].map(([x, y]) => {
        const b = blowBubble(world, bee)
        b.x = x
        b.y = y
        return b
      })
      popBubble(world, source, startChain(world), 0)
      expect(others.map(b => b.popDelay > 0)).toEqual([timed, false, true])
      expect(bee.score).toBe(defeatScore(1) + (timed ? OPENING_POINTS : 0))
    }
  })

  it('pays by chain position and caps the fourth catch', () => {
    const { world, players: [bee] } = arenaWorld()
    const chain = startChain(world)
    for (let n = 1; n <= 4; n++) {
      const pest = createEnemy(world, 'hornet', 300, 300, 1, { entering: false })
      pest.action = 'aim'
      expect(hasOpening(pest)).toBe(true)
      const shot = blowBubble(world, bee)
      trapEnemy(world, pest, shot)
      expect(hasOpening(pest)).toBe(false)
      const before = bee.score
      popBubble(world, shot, chain, 0)
      expect(bee.score - before).toBe(defeatScore(n) + OPENING_POINTS * Math.min(n, 3))
    }
  })
})

