// games/solomon/rooms/tower-draw.fixtures.test.ts
//
// Made-up admitted content for the draw and the climb specs: five worlds of
// plain rooms, a sixth world competing for the second storey, and the seven
// offers. Signatures here are readable stand-ins; the draw only orders them.

import type { ItemMember, TowerWorldMember } from '../parts/content-members.js'
import { EMPTY, WALL, type Cell, type LevelDef, type OfferEffect, type RoomRole, type TowerMarks, type WorldLook } from './room-format.js'
import type { AdmittedSet } from './tower-draw.js'
import type { TowerRoom } from './tower-format.js'

export const LOOKS: readonly WorldLook[] = ['cellar', 'kiln', 'tide', 'loft', 'crown']

export function marks(extra: Partial<TowerMarks> = {}): TowerMarks {
  return {
    rootBuds: [], crumble: [], sconces: [], draughts: [], vaultDoor: null, vaultExit: null, keepsake: null, glints: [],
    trader: null, plinths: [], lectern: null, exit: null, boss: null, keySpawn: null, stands: [], ...extra,
  }
}

/** A 16 by 12 room with a wall border, Wren at the left and the door at the right. */
export function plainLevel(name: string, look: WorldLook, roomMarks: TowerMarks, extra: Partial<LevelDef> = {}): LevelDef {
  const cols = 16, rows = 12
  const tiles: number[] = []
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    tiles.push(row === 0 || row === rows - 1 || col === 0 || col === cols - 1 ? WALL : EMPTY)
  }
  const player: Cell = { col: 2, row: rows - 2 }, door: Cell = { col: cols - 3, row: rows - 2 }
  return {
    name, cols, rows, tiles, player, door, enemies: [], items: [{ kind: 'key', col: 8, row: rows - 2 }], mirrors: [],
    ...extra, tower: { look, danger: 'none', marks: roomMarks, foes: [] },
  }
}

export function room(id: string, world: string, role: RoomRole, tier: 'a' | 'b' | null, rank: number | null, look: WorldLook = 'cellar'): TowerRoom {
  const pool = role === 'pool'
  const roomMarks = marks(pool ? { vaultDoor: { col: 15, row: 6 }, keepsake: { col: 5, row: 5 } } : {})
  return { id, name: id, world, role, tier, rank, candle: 10000, level: plainLevel(id, look, roomMarks), route: [] }
}

export function worldMember(id: string, storey: 1 | 2 | 3 | 4 | 5, look: WorldLook): TowerWorldMember {
  return {
    id, name: `World ${id}`, storey, look, danger: 'roots', candle: 10000, tune: null,
    set: {
      id: `set-${id}`, name: `Set ${id}`,
      pieces: [{ id: `${id}-one`, name: 'One', look: 'piece' }, { id: `${id}-two`, name: 'Two', look: 'piece' }, { id: `${id}-three`, name: 'Three', look: 'piece' }],
      unlock: { kind: 'offer', id: 'offer-key-finder' },
    },
  }
}

export function offer(id: string, effect: OfferEffect, price: number, unlockedBy: string | null = null): ItemMember {
  return { id, name: id, note: `${id} note`, look: id, offer: { effect, amount: 1, price, unlockedBy } }
}

/** One world's rooms: an opener, a showcase, a boss, and `a` + `b` pool rooms. */
export function worldRooms(world: string, look: WorldLook, a = 7, b = 7, openers = 1): AdmittedSet['rooms'][number][] {
  const out: AdmittedSet['rooms'][number][] = []
  for (let index = 0; index < openers; index++) out.push({ sig: `sig-${world}-opener-${index}`, room: room(`${world}-opener-${index}`, world, 'opener', null, null, look) })
  out.push({ sig: `sig-${world}-showcase`, room: room(`${world}-showcase`, world, 'showcase', null, null, look) })
  out.push({ sig: `sig-${world}-boss`, room: room(`${world}-boss`, world, 'boss', null, null, look) })
  for (let rank = 1; rank <= a; rank++) out.push({ sig: `sig-${world}-a${rank}`, room: room(`${world}-a${rank}`, world, 'pool', 'a', rank, look) })
  for (let rank = 1; rank <= b; rank++) out.push({ sig: `sig-${world}-b${rank}`, room: room(`${world}-b${rank}`, world, 'pool', 'b', 7 + rank, look) })
  return out
}

export const OFFERS: AdmittedSet['items'] = [
  { sig: 'sig-offer-life', item: offer('offer-life', 'life', 8) },
  { sig: 'sig-offer-embers', item: offer('offer-embers', 'embers', 3) },
  { sig: 'sig-offer-wax-drop', item: offer('offer-wax-drop', 'wax-drop', 4) },
  { sig: 'sig-offer-ward', item: offer('offer-ward', 'ward', 5) },
  { sig: 'sig-offer-key-finder', item: offer('offer-key-finder', 'key-finder', 5, 'set-w1') },
  { sig: 'sig-offer-slow-sand', item: offer('offer-slow-sand', 'slow-sand', 4, 'set-w3') },
  { sig: 'sig-offer-chime', item: offer('offer-chime', 'chime', 3, 'set-w4') },
]

/** Five whole worlds (w1..w5), a sixth (x2) competing for storey 2, a second opener on storey 3, and the offers. */
export function fullAdmitted(): AdmittedSet {
  const worlds: AdmittedSet['worlds'][number][] = []
  const rooms: AdmittedSet['rooms'][number][] = []
  for (let storey = 1; storey <= 5; storey++) {
    const id = `w${storey}`, look = LOOKS[storey - 1]!
    worlds.push({ sig: `sig-world-${id}`, world: worldMember(id, storey as 1 | 2 | 3 | 4 | 5, look) })
    rooms.push(...worldRooms(id, look, 7, 7, storey === 3 ? 2 : 1))
  }
  worlds.push({ sig: 'sig-world-x2', world: worldMember('x2', 2, 'kiln') })
  rooms.push(...worldRooms('x2', 'kiln', 4, 4))
  return { worlds, rooms, items: OFFERS }
}

/** A stand-in signature as a kept record needs one: 64 hex characters from FNV-1a, for specs only. */
export function hexSig(text: string): string {
  let out = ''
  for (let round = 0; out.length < 64; round++) {
    let hash = 0x811c9dc5 ^ round
    for (const char of text) { hash ^= char.charCodeAt(0); hash = Math.imul(hash, 0x01000193) >>> 0 }
    out += hash.toString(16).padStart(8, '0')
  }
  return out.slice(0, 64)
}

/** The same content with stand-in signatures a kept record accepts. */
export function withHexSigs(admitted: AdmittedSet): AdmittedSet {
  return {
    worlds: admitted.worlds.map(entry => ({ ...entry, sig: hexSig(entry.sig) })),
    rooms: admitted.rooms.map(entry => ({ ...entry, sig: hexSig(entry.sig) })),
    items: admitted.items.map(entry => ({ ...entry, sig: hexSig(entry.sig) })),
  }
}
