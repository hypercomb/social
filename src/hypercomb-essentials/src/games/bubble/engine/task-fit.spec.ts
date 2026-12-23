// games/bubble/engine/task-fit.spec.ts
//
// Which tasks fit a round, and the words the cards, notes and popups say.

import { describe, expect, it } from 'vitest'
import type { ClimbLayout, RoundDefinition } from '../rounds/round-format.js'
import { FLOOR_ROW, ROUND_COLUMNS, ROUND_ROWS } from '../rounds/round-format.js'
import { LETTER_EVERY, QUICK_CLEAR_BASE, QUICK_CLEAR_PER_PEST, SPECIAL_EVERY } from './constants.js'
import type { TaskCardFields } from './task-fit.js'
import { TASK_WORDS } from './types.js'
import {
  TASK_CARDS, climbGoalText, keepsakeHintText, passiveLeftText, passivePopupText, rangeKeyText, taskCardText, taskFits,
  trapHoldNoteText,
} from './task-fit.js'

function roundWith(ants: number): RoundDefinition {
  const grid: string[][] = Array.from({ length: ROUND_ROWS }, (_, row) =>
    Array.from({ length: ROUND_COLUMNS }, (_, col) => (col === 0 || col === ROUND_COLUMNS - 1 || row === FLOOR_ROW ? '#' : '.')))
  for (let i = 0; i < ants; i++) grid[FLOOR_ROW - 1][4 + i * 2] = 'a'
  return { id: 'fit-1', name: 'Fit', world: 'orchard', kind: 'normal', map: grid.map(line => line.join('')), gather: { col: 16, row: 5 } }
}

const task = (fields: Partial<TaskCardFields>): TaskCardFields =>
  ({ word: 'chain', count: 1, seconds: 30, pest: null, ...fields }) as TaskCardFields

describe('taskFits', () => {
  it('a chain fits only a round with as many pests', () => {
    expect(taskFits(task({ word: 'chain', count: 3 }), roundWith(3))).toBe(true)
    expect(taskFits(task({ word: 'chain', count: 4 }), roundWith(3))).toBe(false)
  })

  it('a task to trap a kind fits only a round with that many of it', () => {
    expect(taskFits(task({ word: 'trap', count: 2, pest: 'ant' }), roundWith(2))).toBe(true)
    expect(taskFits(task({ word: 'trap', count: 2, pest: 'wasp' }), roundWith(2))).toBe(false)
  })

  it('§1.28: letters fit at LETTER_EVERY × (count + 1) seconds and not a second less', () => {
    for (const count of [1, 2]) {
      expect(taskFits(task({ word: 'letters', count, seconds: LETTER_EVERY * (count + 1) }), roundWith(1))).toBe(true)
      expect(taskFits(task({ word: 'letters', count, seconds: LETTER_EVERY * (count + 1) - 1 }), roundWith(1))).toBe(false)
    }
  })

  it('§1.28: specials need a special, and SPECIAL_EVERY × count seconds', () => {
    const special = { ...roundWith(1), special: 'stinger' as const }
    expect(taskFits(task({ word: 'specials', count: 2, seconds: SPECIAL_EVERY * 2 }), special)).toBe(true)
    expect(taskFits(task({ word: 'specials', count: 2, seconds: SPECIAL_EVERY * 2 - 1 }), special)).toBe(false)
    expect(taskFits(task({ word: 'specials', count: 2, seconds: SPECIAL_EVERY * 2 }), roundWith(1))).toBe(false)
  })

  it('§1.28: treats fit up to as many as the pests', () => {
    expect(taskFits(task({ word: 'treats', count: 3 }), roundWith(3))).toBe(true)
    expect(taskFits(task({ word: 'treats', count: 4 }), roundWith(3))).toBe(false)
  })

  it('§1.28: a quick clear fits at QUICK_CLEAR_BASE + QUICK_CLEAR_PER_PEST × pests seconds (10 + 5 a pest)', () => {
    expect([QUICK_CLEAR_BASE, QUICK_CLEAR_PER_PEST]).toEqual([10, 5])
    const pests = 3
    const least = QUICK_CLEAR_BASE + QUICK_CLEAR_PER_PEST * pests
    expect(taskFits(task({ word: 'quick-clear', seconds: least }), roundWith(pests))).toBe(true)
    expect(taskFits(task({ word: 'quick-clear', seconds: least - 1 }), roundWith(pests))).toBe(false)
  })

  it('few blows fit at pests + 2', () => {
    expect(taskFits(task({ word: 'few-blows', count: 5 }), roundWith(3))).toBe(true)
    expect(taskFits(task({ word: 'few-blows', count: 4 }), roundWith(3))).toBe(false)
  })

  it('no-floor fits only a round with somewhere to stand off the floor', () => {
    expect(taskFits(task({ word: 'no-floor' }), roundWith(1))).toBe(false)
  })
})

describe('the words', () => {
  it('a card names its pest, one or many', () => {
    expect(taskCardText(task({ word: 'trap', count: 1, pest: 'ant' }))).toContain('ant')
    expect(taskCardText(task({ word: 'trap', count: 2, pest: 'ant' }))).toContain('ants')
  })

  it('every word has a card, and a filled card keeps no placeholder', () => {
    expect(Object.keys(TASK_CARDS).sort()).toEqual([...TASK_WORDS].sort())
    for (const word of TASK_WORDS) {
      const text = taskCardText(task({ word, count: 2, seconds: 45, pest: 'ant' }))
      expect(text, word).not.toMatch(/[{}]/)
      if (TASK_CARDS[word].includes('{count}')) expect(text).toContain('2')
      if (TASK_CARDS[word].includes('{seconds}')) expect(text).toContain('45 s')
    }
    expect(taskCardText(task({ word: 'chain', count: 3, seconds: 20 }))).toBe('Chain 3 pests in 20 s')
  })

  it('a keepsake hint fills in its traps', () => {
    expect(keepsakeHintText('traps', 5)).toBe('trap 5 pests')
  })

  it('the trap-hold note says the passive and what is left of it', () => {
    expect(trapHoldNoteText(27, true, null)).toBe('Sleepy pests: 27 s to gather a chain')
    expect(trapHoldNoteText(27, false, null)).toBe('Sleepy pests: 27 s in a bubble')
    const bell = { kind: 'hushbell', row: null, rounds: 3, roundsLeft: 3, fresh: false } as const
    expect(trapHoldNoteText(27, false, { ...bell })).toBe('Hushbell: 27 s naps, 2 more rounds')
    expect(passiveLeftText({ ...bell }, true)).toBe('This round and 2 more')
    expect(passiveLeftText({ ...bell, fresh: true }, true)).toBe('The next 3 rounds')
    expect(passivePopupText('hushbell', 1, true)).toBe('Hushbell: 1 round')
    expect(passivePopupText('hushbell', 5, false)).toBe('Hushbell: still 5 rounds')
  })

  it('the range key: L for one bee, / and E for two', () => {
    expect(rangeKeyText(1, 0)).toBe('L')
    expect(rangeKeyText(2, 0)).toBe('/')
    expect(rangeKeyText(2, 1)).toBe('E')
  })

  it('a goal climb\'s line names its goal', () => {
    const climb = { goal: 'keys', door: { col: 1, row: 1 }, keys: [{ col: 2, row: 2 }, { col: 3, row: 3 }], levers: [], gates: [], jar: null } as unknown as ClimbLayout
    expect(climbGoalText(climb)).toBe('Gather the 2 pollen keys, then climb to the hive door')
    expect(climbGoalText({ ...climb, goal: 'tide' })).toContain('tide')
  })
})
