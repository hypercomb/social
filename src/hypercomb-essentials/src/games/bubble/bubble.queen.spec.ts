// games/bubble/bubble.queen.spec.ts
//
// /bubble round <n>: the number reaches the game as typed. The game, not the
// queen, knows how many rounds the hive holds.

import { EffectBus } from '@hypercomb/core'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BubbleQueenBee } from './bubble.queen.js'

const drone = { gameDormant: false, open: vi.fn(), close: vi.fn(), toggle: vi.fn(() => true) }
const logs: string[] = []
EffectBus.on<{ message: string }>('activity:log', ({ message }) => { logs.push(message) })

beforeEach(() => {
  ;(window as unknown as { ioc: unknown }).ioc = {
    get: (key: string) => (key === '@diamondcoreprocessor.com/BubbleDrone' ? drone : undefined),
  }
  drone.gameDormant = false
  drone.open.mockClear()
  logs.length = 0
})

describe('/bubble round <n>', () => {
  it('hands the round number to the game as typed, past the shipped campaign\'s last round too', async () => {
    const queen = new BubbleQueenBee()
    await queen.invoke('round 5')
    await queen.invoke('Round 41')
    expect(drone.open.mock.calls).toEqual([[{ startNumber: 5 }], [{ startNumber: 41 }]])
    expect(logs.at(-1)).toContain('starting at round 41')
  })

  it('refuses what is not a whole round number from 1, and opens nothing', async () => {
    const queen = new BubbleQueenBee()
    for (const typed of ['0', '-2', '2.5', 'two', '1e400']) {
      logs.length = 0
      await queen.invoke(`round ${typed}`)
      expect(logs, typed).toHaveLength(1)
      expect(logs[0], typed).toContain('whole number from 1 to the run\'s length')
    }
    expect(drone.open).not.toHaveBeenCalled()
  })

  it('says the game is switched off rather than opening it', async () => {
    drone.gameDormant = true
    await new BubbleQueenBee().invoke('round 3')
    expect(drone.open).not.toHaveBeenCalled()
    expect(logs.at(-1)).toContain('switched off')
  })
})
