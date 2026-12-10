// games/solomon/rooms/legacy-vocabulary.spec.ts
//
// THE WORDS A SAVE ALREADY HOLDS NEVER CHANGE. Rooms, saves and creations in
// people's hives spell their finds, foes, rifts, themes and foe states with
// these words, and are read against these bounds. A new word may be added
// beside them (a list here then grows on purpose, in the same commit); none is
// ever renamed or taken away, and no read bound narrows.

import { describe, expect, it } from 'vitest'
import { COYOTE_TIME, FIRE_COOLDOWN, FOE_TUNING, MIRROR_CAP, MIRROR_INTERVAL, SCROLL_CAP, TILE } from '../engine/constants.js'
import { ENEMY_OPTIONAL, ENEMY_STATES } from '../engine/snapshot.js'
import { ENEMY_KINDS, ITEM_KINDS, MIRROR_KINDS, fromAscii, sanitizeLevel } from './room-format.js'

const ROOM = [
  '#####',
  '#D.K#',
  '#P..#',
  '#####',
]

describe('the persisted words of the old rooms and saves', () => {
  it('keeps every find word', () => {
    expect([...ITEM_KINDS]).toEqual([
      'key', 'jewel', 'treasure', 'bell', 'jar', 'superjar', 'scroll', 'hourglass', 'hourglassHalf', 'fairy', 'life',
      'seal', 'zodiac', 'wings', 'pageTime', 'pageSpace', 'princess', 'stele', 'chest', 'barrier',
    ])
  })

  it('keeps every foe word and every rift word', () => {
    expect([...ENEMY_KINDS]).toEqual(['goblin', 'gargoil', 'ghost', 'demonhead', 'dragon', 'panel', 'neul', 'saramandor', 'sparkball'])
    expect([...MIRROR_KINDS]).toEqual(['demonhead', 'saramandor'])
  })

  it('keeps the four themes, and drops any other word', () => {
    for (const theme of ['sandstone', 'verdant', 'crystal', 'abyss']) {
      const level = sanitizeLevel(JSON.parse(JSON.stringify({ ...fromAscii('themed', ROOM), theme })))
      expect(level?.theme, theme).toBe(theme)
    }
    expect(sanitizeLevel(JSON.parse(JSON.stringify({ ...fromAscii('themed', ROOM), theme: 'marble' })))?.theme).toBeUndefined()
  })

  it('keeps the seventeen foe state words, in order', () => {
    expect(ENEMY_STATES).toEqual([
      'patrol', 'chase', 'scan', 'windup', 'punch', 'attack', 'recover', 'flee', 'hover', 'align', 'swoop', 'rise', 'drift',
      'dart', 'hunt', 'stun', 'stagger',
    ])
  })

  it('lets an older save lack only the fields it always could (this list may only grow)', () => {
    expect([...ENEMY_OPTIONAL]).toEqual(expect.arrayContaining(['guard']))
  })

  it('keeps the read bounds and the foe sizes a save is checked against', () => {
    expect(SCROLL_CAP).toBe(8)
    expect(MIRROR_CAP).toBe(3)
    expect(MIRROR_INTERVAL).toBe(2.4)
    expect(COYOTE_TIME).toBe(0.08)
    expect(FIRE_COOLDOWN).toBe(0.28)
    const sizes = Object.fromEntries(Object.entries(FOE_TUNING).map(([kind, tuning]) => [kind, [tuning.w, tuning.h]]))
    expect(sizes).toEqual({
      goblin: [TILE * 0.72, TILE * 0.84],
      gargoil: [TILE * 0.78, TILE * 0.82],
      dragon: [TILE * 0.86, TILE * 0.78],
      saramandor: [TILE * 0.7, TILE * 0.74],
      ghost: [TILE * 0.74, TILE * 0.74],
      neul: [TILE * 0.66, TILE * 0.66],
      sparkball: [TILE * 0.58, TILE * 0.58],
      demonhead: [TILE * 0.6, TILE * 0.6],
      panel: [TILE * 0.9, TILE * 0.9],
    })
    expect(TILE).toBe(32)
  })
})
