import { BRICK, EMPTY, WALL, type LevelDef } from './room-format.js'
import { emptyLevel } from './creations.js'

/** A remixable workshop lesson. The floor catches missed jumps. */
export function fernLoft(): LevelDef {
  const room = emptyLevel('The Fern Loft', 18, 12)
  room.player.row = 9
  room.theme = 'verdant'
  const tile = (x: number, y: number, value: number) => { room.tiles[y * room.cols + x] = value }
  for (let x = 1; x < 17; x++) tile(x, 10, x === 5 || x === 6 ? EMPTY : WALL)
  for (let x = 8; x <= 11; x++) tile(x, 10, BRICK)
  for (let x = 12; x < 17; x++) tile(x, 7, WALL)
  // A higher path back to the left rewards a second spring jump.
  for (let x = 5; x <= 7; x++) tile(x, 7, BRICK)
  for (let x = 1; x <= 4; x++) tile(x, 4, WALL)
  room.door = { col: 16, row: 6 }
  room.items.push(
    { col: 2, row: 3, kind: 'treasure', value: 7500 },
    { col: 3, row: 3, kind: 'bell' },
    { col: 6, row: 6, kind: 'jewel', value: 1500 },
    { col: 2, row: 9, kind: 'treasure', relic: 'bridge' },
    { col: 4, row: 9, kind: 'treasure', relic: 'lantern' },
    { col: 8, row: 9, kind: 'treasure', relic: 'spring', secret: true, hidden: true, deep: true },
    { col: 9, row: 9, kind: 'jewel', value: 500 },
    { col: 13, row: 6, kind: 'key' },
    { col: 15, row: 6, kind: 'treasure', value: 5000, secret: true, hidden: true, deep: true },
  )
  return room
}
