import { describe, expect, it } from 'vitest'
import { CHAMBERS } from './chamber-places.js'

describe('CHAMBERS', () => {
  it('holds the eleven overhead chambers, and only the Undercroft and the Sump carry foes', () => {
    expect(CHAMBERS).toHaveLength(11)
    const withFoes = CHAMBERS.filter(chamber => (chamber.foes ?? []).length > 0).map(chamber => chamber.id)
    expect(withFoes).toEqual(['undercroft', 'the-sump'])
    const kinds = new Set(CHAMBERS.flatMap(chamber => (chamber.foes ?? []).map(foe => foe.kind)))
    expect([...kinds].sort()).toEqual(['flitter', 'prowler'])
  })
})
