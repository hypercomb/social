// games/solomon/packs/tower-common/tower-common.rows.spec.ts
//
// The Tower pack's texts read strictly, as written: the landing and the
// Vault are proven on the real engine, and the offers and charms carry the
// prices, effects, counters and unlocks the climb is balanced on.

import { describe, expect, it } from 'vitest'
import { readMember, type ItemMember } from '../../parts/content-members.js'
import { countTowerSkill, newTowerRun, readTowerRunDoc, startTowerRoom } from '../../places/tower-run.js'
import { drawTowerRun } from '../../rooms/tower-draw.js'
import { fullAdmitted, withHexSigs } from '../../rooms/tower-draw.fixtures.test.js'
import { checkRoute } from '../../rooms/route-check.js'
import { readTowerRoom, type TowerRoom } from '../../rooms/tower-format.js'
import { TOWER_COMMON_ROWS } from './tower-common.rows.js'

const NO_FOES_OR_ITEMS = { foe: () => null, item: () => null }

const rooms: TowerRoom[] = []
const items: ItemMember[] = []
for (const text of TOWER_COMMON_ROWS) {
  if (text.startsWith('solomon:tower-room 1\n')) {
    const reading = readTowerRoom(text, NO_FOES_OR_ITEMS)
    if (reading.ok) rooms.push(reading.room)
  } else {
    const reading = readMember(text)
    if (reading.ok && reading.meaning === 'solomon:item') items.push(reading.value as ItemMember)
  }
}

describe('the Tower pack', () => {
  it('every text reads strictly, and every id is its own', () => {
    expect(rooms.length + items.length).toBe(TOWER_COMMON_ROWS.length)
    const ids = [...rooms.map(room => room.id), ...items.map(item => item.id)]
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('holds one landing and one Vault, each proven by its route', () => {
    expect(rooms.map(room => room.role).sort()).toEqual(['landing', 'vault'])
    for (const room of rooms) expect(checkRoute(room)).toMatchObject({ ok: true })
  })

  it('the landing has Quill, three plinths, the lectern and the way out; the Vault keeps its candle', () => {
    const landing = rooms.find(room => room.role === 'landing')!.level.tower!.marks
    expect(landing.trader).not.toBeNull()
    expect(landing.plinths).toHaveLength(3)
    expect(landing.lectern).not.toBeNull()
    expect(landing.exit).not.toBeNull()
    const vault = rooms.find(room => room.role === 'vault')!
    expect(vault.candle).toBe(3000)
    expect(vault.level.tower!.marks.glints).toHaveLength(16)
    expect(vault.level.tower!.marks.vaultExit).not.toBeNull()
  })

  it('the offers are the climb\'s own table', () => {
    const offers = items.filter(item => item.offer).map(item => [item.id, item.name, item.offer!.effect, item.offer!.amount, item.offer!.price, item.offer!.unlockedBy])
    expect(offers).toEqual([
      ['offer-life', 'Spare candle', 'life', 1, 8, null],
      ['offer-embers', 'Ember jar', 'embers', 2, 3, null],
      ['offer-wax-drop', 'Wax drop', 'wax-drop', 1, 4, null],
      ['offer-ward', 'Ward Stone', 'ward', 1, 5, null],
      ['offer-key-finder', 'Key Whistle', 'key-finder', 1, 5, 'gardeners-set'],
      ['offer-slow-sand', 'Damp Wick', 'slow-sand', 1, 4, 'beachcombers-set'],
      ['offer-chime', 'Chime', 'chime', 1, 3, 'clockmakers-set'],
    ])
  })

  it('the charms are earned by their counters', () => {
    const charms = items.filter(item => item.charm).map(item => [item.name, item.charm!.effect, item.charm!.counter, item.charm!.count])
    expect(charms).toEqual(expect.arrayContaining([
      ["Mason's Thimble", 'ember-start', 'crush', 10],
      ['Plumb Bob', 'drop-short', 'drop', 6],
      ['Hazel Fork', 'dowse-wide', 'deep', 3],
      ['Unsinged Glove', 'ward-once', 'clean', 5],
      ['Slow Wick', 'candle-slow', 'wick', 6],
      ['Moon Bow', 'key-moon', 'clean', 2],
      ['Sun Prism', 'gem-sun', 'wick', 3],
      ['Coal Acorn', 'purse-ember', 'deep', 1],
    ]))
  })

  for (const { id, charm } of items) {
    if (!charm) continue
    it(`${id} survives a save and activates exactly once at the next room`, () => {
      const rules = [{ id, ...charm }]
      let run = newTowerRun(5, drawTowerRun(5, withHexSigs(fullAdmitted())), 'done')!
      for (let n = 1; n < charm.count; n++) {
        run = countTowerSkill(run, charm.counter, rules).run
        expect(run.queued).toEqual([])
      }
      const earned = countTowerSkill(run, charm.counter, rules).run
      expect(earned.charms).toEqual([])
      const resumed = readTowerRunDoc(JSON.parse(JSON.stringify(earned)))!
      const started = startTowerRoom(countTowerSkill(resumed, charm.counter, rules).run)
      expect(started.shown).toEqual([{ id, from: 'skill', effect: charm.effect }])
      expect(started.run.charms).toEqual(started.shown)
      expect(countTowerSkill(started.run, charm.counter, rules).earned).toEqual([])
    })
  }
})
