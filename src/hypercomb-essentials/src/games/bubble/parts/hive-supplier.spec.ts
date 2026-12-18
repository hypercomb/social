// games/bubble/parts/hive-supplier.spec.ts
//
// The hive's round tiles become round rows: the header is added, so a tile
// lifted from a wave 1 map reads as a round, and an unedited one meets the
// pack's row at one signature.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { encodeRoundText } from '../hive/round-tiles.js'
import { MEADOW_ROUNDS } from '../rounds/meadow.js'
import type { RoundDefinition } from '../rounds/round-format.js'
import { readRound } from './parts-format.js'
import { partsContext, textOf } from './parts-fixture.test.js'

const authored = vi.hoisted(() => ({ value: null as { rounds: RoundDefinition[]; problems: string[] } | null }))
vi.mock('../hive/round-surface.js', () => ({ readAuthoredRounds: async () => authored.value }))

const { hiveRoundTexts, liftedRoundTexts } = await import('./hive-supplier.js')

describe('the hive supplier', () => {
  beforeEach(() => { authored.value = null })

  it('gives no rows when the hive has no readable branch', async () => {
    expect(await hiveRoundTexts(partsContext())).toEqual([])
  })

  it('lifts each round tile to a round row, in tile order', async () => {
    authored.value = { rounds: [MEADOW_ROUNDS[2], MEADOW_ROUNDS[0]], problems: [] }
    const texts = await hiveRoundTexts(partsContext())
    expect(texts).toEqual([textOf('round', MEADOW_ROUNDS[2]), textOf('round', MEADOW_ROUNDS[0])])
    for (const text of texts) expect(readRound(text).problems).toEqual([])
  })

  it('a tile\'s own headerless text is not a row; the lifted one is, and is the pack\'s text', () => {
    expect(readRound(encodeRoundText(MEADOW_ROUNDS[0])).value).toBeNull()
    expect(liftedRoundTexts([MEADOW_ROUNDS[0]])).toEqual([textOf('round', MEADOW_ROUNDS[0])])
  })
})
