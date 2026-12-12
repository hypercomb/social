// A Tower room's words travel in one optional field. A legacy room's identity
// for its saves never moves; a Tower room's includes its words.
import { describe, expect, it } from 'vitest'
import { cloneLevel, fromAscii, sanitizeLevel, type LevelDef, type TowerLevel } from './room-format.js'
import { ROOMS } from './labyrinth-rooms.js'
import { createRoomWorld, definitionKey } from '../engine/world.js'
import { Engine } from '../engine/engine.js'
import { stepRoom } from '../engine/step.js'
import { SIM_DT } from '../engine/constants.js'

const MARKS: TowerLevel['marks'] = {
  rootBuds: [], crumble: [], sconces: [], draughts: [], vaultDoor: null, vaultExit: null, keepsake: null, glints: [],
  trader: null, plinths: [], lectern: null, exit: null, boss: null, keySpawn: null, stands: [],
}
const TOWER: TowerLevel = { look: 'kiln', danger: 'none', marks: MARKS, foes: [] }
const plain = (): LevelDef => fromAscii('Pin', ['########', '#P.K..D#', '########'])

describe('a Tower level', () => {
  it('leaves every legacy key where it was', () => {
    expect(definitionKey(plain())).toBe('116:ec0c8b81')
    expect(definitionKey(ROOMS[0]!.level)).toBe('735:a9f12ba6')
  })

  it('folds its words into the key only when present', () => {
    const tower = { ...plain(), tower: TOWER }
    expect(definitionKey(tower)).not.toBe(definitionKey(plain()))
    expect(definitionKey({ ...plain(), tower: { ...TOWER, look: 'tide' } })).not.toBe(definitionKey(tower))
    // Key order does not matter: the words are written canonically.
    const reordered = { ...plain(), tower: { foes: [], marks: MARKS, danger: 'none', look: 'kiln' } as TowerLevel }
    expect(definitionKey(reordered)).toBe(definitionKey(tower))
  })

  it('is dropped by the stored-level reader, and copied by cloneLevel only when present', () => {
    const tower = { ...plain(), tower: TOWER }
    expect(sanitizeLevel(JSON.parse(JSON.stringify(tower)))).not.toHaveProperty('tower')
    expect(cloneLevel(plain())).not.toHaveProperty('tower')
    const copy = cloneLevel(tower)
    expect(copy.tower).toEqual(TOWER)
    expect(copy.tower).not.toBe(TOWER)
  })

  it('gives a world Tower state only in a Tower room, and a legacy room steps as before', () => {
    expect(createRoomWorld(plain()).tower).toBeNull()
    const world = createRoomWorld({ ...plain(), tower: TOWER }, { wardCharges: 2 })
    expect(world.tower).toEqual({ danger: null, boss: null, hurtCells: [], light: 0, wards: 2, sun: 0, moon: 0, vaultOpen: false, foeScale: [] })
    for (let i = 0; i < 30; i++) stepRoom(world, SIM_DT)
    expect(world.state).toBe('playing')
  })

  it('is started afresh when an engine loads a room, and gone when it loads a legacy room', () => {
    const engine = new Engine(plain(), { wardCharges: 2 })
    expect(engine.world.tower).toBeNull()
    engine.load({ ...plain(), tower: TOWER })
    expect(engine.world.tower).toEqual({ danger: null, boss: null, hurtCells: [], light: 0, wards: 2, sun: 0, moon: 0, vaultOpen: false, foeScale: [] })
    engine.world.tower!.wards = 0
    engine.world.tower!.vaultOpen = true
    engine.load({ ...plain(), tower: TOWER })
    expect(engine.world.tower).toMatchObject({ wards: 2, vaultOpen: false })
    engine.load(plain())
    expect(engine.world.tower).toBeNull()
  })
})
