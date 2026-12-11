// games/solomon/places/labyrinth-journey.ts
//
// A walk through the labyrinths: the rooms visited and their engines, the
// sigils held, the stats carried between rooms, the squares that lead out,
// and the journey's save, read strictly.

import { Engine } from '../engine/engine.js'
import { MAX_AMMO, SCROLL_CAP, TILE } from '../engine/constants.js'
import type { EngineSnapshot } from '../engine/types.js'
import {
  COMBAT_SKILLS, EMPTY, WALL, type Cell, type CombatSkillId, type LevelDef, type SpellKind, type WeaponKind,
} from '../rooms/room-format.js'
import {
  LABYRINTHS, NPC_RELICS, ROOMS, ROOM_COLS, describeRequirement, roomId, roomTopology, type LabyrinthDef, type RoomDef, type RoomDoor, type RoomRelic, type SigilRequirement,
} from '../rooms/labyrinth-rooms.js'

export interface SigilInventory {
  triangles: Set<number>
  hexagon: boolean
  /** Becomes permanent as soon as the center and all six points are held. */
  star: boolean
  relicIds: Set<string>
}
export interface JourneyProgress {
  version: 1
  relicIds: string[]
  score: number
  fairyCount: number
}
export interface JourneyStats {
  score: number; lives: number; fairyCount: number; sealCount: number
  pageTime: boolean; pageSpace: boolean; ammo: boolean[]; ammoCap: number
  kit: CombatSkillId[]; weapon: WeaponKind | null; spell: SpellKind | null
}
export interface JourneySnapshot {
  version: 1
  roomIds: string[]
  activeRoomId: string | null
  rooms: { id: string; topologyKey: string; state: EngineSnapshot }[]
  progress: JourneyProgress
  visited: string[]
  lastRooms: [labyrinthId: string, roomId: string][]
  arrivalDoorId: string | null
  stats: JourneyStats
}
const saveObject = (raw: unknown): raw is Record<string, unknown> => !!raw && typeof raw === 'object' && !Array.isArray(raw)
const saveInteger = (raw: unknown, max: number): raw is number => typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw <= max
export type DoorResult = { kind: 'travelled' | 'locked' | 'out-of-range' | 'inactive'; message: string }

/** How long Wren walks against a solid square that leads in before it takes her. */
const SQUARE_PUSH = 0.3

/** The ways out of a side-view room — its seated squares, a cavern's mouth
 *  and its way deeper — and who is passing through which. An open square is
 *  passed by stepping into it, as a door is; a solid one (a stone in the
 *  wall, a brick) by walking against it a moment. A way just used is held
 *  until Wren steps away, so arriving never bounces her straight back. */
export class SquarePasses {
  #push: { id: string; t: number } | null = null
  #held: { id: string; cell: Cell } | null = null

  reset(): void { this.#push = null; this.#held = null }

  /** Hold a way until Wren steps clear of it. */
  hold(id: string, cell: Cell): void {
    this.#push = null
    this.#held = { id, cell }
  }

  /** The way Wren passes into this step, if any — reported once. `ways`
   *  maps each way to its square. */
  step(engine: Engine, ways: ReadonlyMap<string, Cell>, dt: number): string | null {
    if (engine.state !== 'playing') { this.#push = null; return null }
    const p = engine.player, cx = p.x + p.w / 2, cy = p.y + p.h / 2
    if (this.#held && Math.hypot(cx - (this.#held.cell.col + 0.5) * TILE, cy - (this.#held.cell.row + 0.5) * TILE) > TILE * 1.25) this.#held = null
    const bodyRow = Math.floor((p.y + p.h - 1) / TILE)
    const ahead = Math.floor((engine.facing > 0 ? p.x + p.w + 1 : p.x - 1) / TILE)
    const pressing = engine.facing > 0 ? engine.input.right : engine.input.left
    let pushing: string | null = null
    for (const [id, cell] of ways) {
      if (this.#held?.id === id) continue
      if (!engine.solidAt(cell.col, cell.row)) {
        if (engine.rectOverlapsCell(p, cell.col, cell.row)) { this.hold(id, cell); return id }
      } else if (pressing && cell.col === ahead && cell.row === bodyRow) pushing = id
    }
    if (!pushing) { this.#push = null; return null }
    const t = (this.#push?.id === pushing ? this.#push.t : 0) + dt
    if (t < SQUARE_PUSH) { this.#push = { id: pushing, t }; return null }
    this.hold(pushing, ways.get(pushing)!)
    return pushing
  }
}

function copyLevel(level: LevelDef): LevelDef {
  return { ...level, tiles: [...level.tiles], player: { ...level.player }, door: { ...level.door }, enemies: level.enemies.map(e => ({ ...e })), items: level.items.map(i => ({ ...i })), mirrors: level.mirrors.map(m => ({ ...m })) }
}

/** Pure journey logic; the view supplies native hydrated room definitions. */
export class LabyrinthJourney {
  readonly rooms: Map<string, RoomDef>
  readonly labyrinths: readonly LabyrinthDef[]
  readonly engines = new Map<string, Engine>()
  readonly visited = new Set<string>()
  readonly completed = new Set<string>()
  readonly inventory: SigilInventory = { triangles: new Set(), hexagon: false, star: false, relicIds: new Set() }
  room: RoomDef | null = null
  engine: Engine | null = null
  lastRelic: RoomRelic | null = null
  #arrivalDoor: string | null = null
  /** The seated squares of the room she stands in, and who is passing which. */
  readonly #squares = new SquarePasses()
  #lastRoom = new Map<string, string>()
  #stats: JourneyStats = {
    score: 0, lives: 3, fairyCount: 0, sealCount: 0, pageTime: false, pageSpace: false, ammo: [] as boolean[], ammoCap: MAX_AMMO,
    kit: [], weapon: null, spell: null,
  }

  constructor(rooms: readonly RoomDef[] = ROOMS, labyrinths: readonly LabyrinthDef[] = LABYRINTHS) {
    this.rooms = new Map(rooms.map(room => [room.id, room]))
    this.labyrinths = labyrinths
  }

  /** Native tile hydration replaces authored input before a room begins play. */
  replaceRoom(room: RoomDef): void {
    if (this.engines.has(room.id)) return
    this.rooms.set(room.id, room)
  }

  has(requirement?: SigilRequirement): boolean {
    if (!requirement) return true
    if (requirement.kind === 'all') return requirement.requirements.every(part => this.has(part))
    if (requirement.kind === 'hexagon') return this.inventory.hexagon
    if (requirement.kind === 'star') return this.inventory.star
    return requirement.point === undefined ? this.inventory.triangles.size >= (requirement.count ?? 1) : this.inventory.triangles.has(requirement.point)
  }

  collected(id: string): boolean { return this.inventory.relicIds.has(id) }

  exportState(): JourneySnapshot {
    this.#bank()
    return {
      version: 1, roomIds: [...this.engines.keys()], activeRoomId: this.room?.id ?? null,
      rooms: [...this.engines].map(([id, engine]) => ({ id, topologyKey: roomTopology(this.rooms.get(id)!), state: engine.exportState() })),
      progress: this.exportProgress(), visited: [...this.visited], lastRooms: [...this.#lastRoom], arrivalDoorId: this.#arrivalDoor,
      stats: { ...this.#stats, ammo: [...this.#stats.ammo], kit: [...this.#stats.kit] },
    }
  }

  /** Native rooms must hydrate before restoration. Invalid or changed individual
   * rooms are skipped; the snapshot never replaces their authored definitions. */
  restoreState(raw: unknown): void {
    if (!saveObject(raw) || raw['version'] !== 1 || !saveObject(raw['stats']) || !saveObject(raw['progress'])) return
    const stats = raw['stats'], progress = raw['progress']
    if (progress['version'] !== 1 || !Array.isArray(progress['relicIds']) || progress['relicIds'].length > 256) return
    if (!Array.isArray(raw['roomIds']) || raw['roomIds'].length > 128 || raw['roomIds'].some(id => typeof id !== 'string')
      || new Set(raw['roomIds']).size !== raw['roomIds'].length || !Array.isArray(raw['rooms']) || raw['rooms'].length > 128
      || !Array.isArray(raw['visited']) || raw['visited'].length > 128 || !Array.isArray(raw['lastRooms']) || raw['lastRooms'].length > 128
      || (raw['activeRoomId'] !== null && typeof raw['activeRoomId'] !== 'string')
      || (raw['arrivalDoorId'] !== null && typeof raw['arrivalDoorId'] !== 'string')) return
    if (!saveInteger(stats['score'], 1e9) || !saveInteger(stats['lives'], 9999) || !saveInteger(stats['fairyCount'], 1e6)
      || !saveInteger(stats['sealCount'], 1e6) || typeof stats['pageTime'] !== 'boolean' || typeof stats['pageSpace'] !== 'boolean'
      || !saveInteger(stats['ammoCap'], SCROLL_CAP) || stats['ammoCap'] < MAX_AMMO || !Array.isArray(stats['ammo'])
      || stats['ammo'].length > stats['ammoCap'] || stats['ammo'].some(value => typeof value !== 'boolean')) return
    // kit/weapon/spell (§3.5.3), mirroring engine.ts's own restoreState() rule
    // one-for-one: absent entirely (a v1/v2 journey saved before the Hush
    // existed) defaults to empty/null; present but forged (an unknown id, a
    // duplicate, or a weapon/spell not actually in the kit) refuses the whole
    // restore, exactly like every other validated field above.
    const rawKit = stats['kit']
    let kit: CombatSkillId[]
    if (rawKit === undefined) kit = []
    else {
      if (!Array.isArray(rawKit) || rawKit.length > COMBAT_SKILLS.length || new Set(rawKit).size !== rawKit.length
        || rawKit.some(id => typeof id !== 'string' || !COMBAT_SKILLS.includes(id as CombatSkillId))) return
      kit = [...rawKit] as CombatSkillId[]
    }
    const rawWeapon = stats['weapon']
    if (rawWeapon !== undefined && rawWeapon !== null
      && (typeof rawWeapon !== 'string' || (rawWeapon !== 'sickle' && rawWeapon !== 'sling') || !kit.includes(rawWeapon as CombatSkillId))) return
    const weapon = (rawWeapon === undefined ? null : rawWeapon) as WeaponKind | null
    const rawSpell = stats['spell']
    if (rawSpell !== undefined && rawSpell !== null
      && (typeof rawSpell !== 'string' || (rawSpell !== 'ward' && rawSpell !== 'ember' && rawSpell !== 'hold') || !kit.includes(rawSpell as CombatSkillId))) return
    const spell = (rawSpell === undefined ? null : rawSpell) as SpellKind | null
    const stage = new LabyrinthJourney([...this.rooms.values()], this.labyrinths)
    stage.restoreProgress(progress)
    stage.#stats = {
      score: stats['score'], lives: stats['lives'], fairyCount: stats['fairyCount'], sealCount: stats['sealCount'],
      pageTime: stats['pageTime'], pageSpace: stats['pageSpace'], ammo: [...stats['ammo']] as boolean[], ammoCap: stats['ammoCap'],
      kit, weapon, spell,
    }
    const roomIds = new Set(raw['roomIds'] as string[]), seen = new Set<string>()
    for (const entry of raw['rooms']) {
      if (!saveObject(entry) || typeof entry['id'] !== 'string' || !roomIds.has(entry['id']) || seen.has(entry['id'])) return
      seen.add(entry['id'])
      const room = this.rooms.get(entry['id'])
      if (!room || entry['topologyKey'] !== roomTopology(room)) continue
      const engine = new Engine({ ...copyLevel(room.level), interconnected: true })
      if (!engine.restoreState(entry['state'])) continue
      for (const gate of room.gates) engine.setTile(gate.col, gate.row, stage.has(gate.requires) ? EMPTY : WALL)
      stage.engines.set(room.id, engine)
    }
    for (const id of raw['visited']) if (typeof id === 'string' && this.rooms.has(id)) stage.visited.add(id)
    for (const id of stage.engines.keys()) stage.visited.add(id)
    for (const entry of raw['lastRooms']) {
      if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[0] !== 'string' || typeof entry[1] !== 'string') continue
      const room = this.rooms.get(entry[1])
      // Where she was in each labyrinth is remembered on its own: the room's
      // engine is gone the moment she left it, and that must not send her
      // back to the entry room after a reload.
      if (room?.labyrinthId === entry[0]) stage.#lastRoom.set(entry[0], room.id)
    }
    const active = typeof raw['activeRoomId'] === 'string' ? this.rooms.get(raw['activeRoomId']) : undefined
    if (active && stage.engines.has(active.id) && stage.canEnterLabyrinth(active.labyrinthId)) {
      stage.room = active
      stage.engine = stage.engines.get(active.id)!
      Object.assign(stage.engine, stage.#stats, { ammo: [...stage.#stats.ammo], kit: [...stage.#stats.kit] })
      stage.#lastRoom.set(active.labyrinthId, active.id)
      stage.#arrivalDoor = active.doors.some(door => door.id === raw['arrivalDoorId']) ? raw['arrivalDoorId'] as string : null
    }
    this.leave()
    this.engines.clear(); for (const [id, engine] of stage.engines) this.engines.set(id, engine)
    this.visited.clear(); for (const id of stage.visited) this.visited.add(id)
    this.completed.clear(); for (const id of stage.completed) this.completed.add(id)
    this.inventory.triangles.clear(); for (const point of stage.inventory.triangles) this.inventory.triangles.add(point)
    this.inventory.relicIds.clear(); for (const id of stage.inventory.relicIds) this.inventory.relicIds.add(id)
    this.inventory.hexagon = stage.inventory.hexagon; this.inventory.star = stage.inventory.star
    this.#stats = stage.#stats; this.#lastRoom = stage.#lastRoom; this.#arrivalDoor = stage.#arrivalDoor
    this.room = stage.room; this.engine = stage.engine; this.lastRelic = null
  }

  /** Only permanent discoveries and totals are durable; chamber action is local. */
  exportProgress(): JourneyProgress {
    this.#bank()
    return { version: 1, relicIds: [...this.inventory.relicIds], score: this.#stats.score, fairyCount: this.#stats.fairyCount }
  }

  /** Restore only known discoveries. Untrusted save data cannot invent abilities. */
  restoreProgress(raw: unknown): void {
    if (!raw || typeof raw !== 'object') return
    const value = raw as Record<string, unknown>
    if (value['version'] !== 1 || !Array.isArray(value['relicIds']) || value['relicIds'].length > 256) return
    const known = new Map([...this.rooms.values()].flatMap(room => room.relics).concat(NPC_RELICS).map(relic => [relic.id, relic]))
    const previousScore = this.engine?.score ?? this.#stats.score
    for (const id of value['relicIds']) {
      if (typeof id !== 'string') continue
      const relic = known.get(id)
      if (relic) this.grantRelic(relic)
    }
    const bounded = (candidate: unknown, maximum: number): candidate is number => typeof candidate === 'number' && Number.isInteger(candidate) && candidate >= 0 && candidate <= maximum
    this.#stats.score = bounded(value['score'], 1_000_000_000) ? value['score'] : previousScore
    if (bounded(value['fairyCount'], 1_000_000)) this.#stats.fairyCount = value['fairyCount']
    if (this.engine) { this.engine.score = this.#stats.score; this.engine.fairyCount = this.#stats.fairyCount }
    this.lastRelic = null
  }

  /** NPC gifts and room discoveries use the same permanent, unique identity. */
  grantRelic(relic: Omit<RoomRelic, keyof Cell> & Partial<Cell>): boolean {
    if (typeof relic.id !== 'string' || !relic.id.trim() || this.collected(relic.id)) return false
    if (!['triangle', 'hexagon', 'star'].includes(relic.kind)) return false
    if (relic.kind === 'triangle' && (!Number.isInteger(relic.point) || relic.point! < 0 || relic.point! >= 6)) return false
    const normalized: RoomRelic = { ...relic, col: relic.col ?? 0, row: relic.row ?? 0 }
    this.inventory.relicIds.add(relic.id)
    if (relic.kind === 'triangle') this.inventory.triangles.add(relic.point!)
    if (relic.kind === 'hexagon') this.inventory.hexagon = true
    if (relic.kind === 'star' || (this.inventory.hexagon && this.inventory.triangles.size === 6)) this.inventory.star = true
    const reward = relic.kind === 'triangle' ? 1000 : 3000
    if (this.engine) {
      this.engine.score += reward
      this.engine.pickupFlash += 1
      this.engine.pickupCell = { col: normalized.col, row: normalized.row }
    } else this.#stats.score += reward
    this.lastRelic = normalized
    for (const labyrinth of this.labyrinths) if (labyrinth.goalRelicId === relic.id) this.completed.add(labyrinth.id)
    this.#applyGates()
    this.#bank()
    return true
  }

  canEnterLabyrinth(id: string): boolean {
    const labyrinth = this.labyrinths.find(candidate => candidate.id === id)
    return !!labyrinth && this.has(labyrinth.requires)
  }

  enterLabyrinth(id: string): boolean {
    const labyrinth = this.labyrinths.find(candidate => candidate.id === id)
    if (!labyrinth || !this.has(labyrinth.requires)) return false
    return this.#enter(this.#lastRoom.get(id) ?? labyrinth.entryRoomId)
  }

  leave(): void {
    this.#bank()
    if (this.engine) this.#releaseInput(this.engine)
    this.#forget()
    this.room = null
    this.engine = null
    this.#arrivalDoor = null
  }

  // ROOMS ALWAYS START FRESH (jwize, 2026-09-21): leaving a room forgets it —
  // enemies, taken items, found secrets, conjured blocks — so the next visit
  // plays it from its authored definition. What follows Wren out is exactly
  // the journey-wide state: her stats (`#bank`), the relics she has collected
  // (`inventory`, each awarded once), and the kit that opens barriers. A room
  // is remembered only while she is standing in it, which is what a save made
  // inside a room still restores.
  #forget(): void {
    if (this.room) this.engines.delete(this.room.id)
  }

  #bank(): void {
    const engine = this.engine
    if (!engine) return
    this.#stats = {
      score: engine.score, lives: engine.lives, fairyCount: engine.fairyCount, sealCount: engine.sealCount,
      pageTime: engine.pageTime, pageSpace: engine.pageSpace, ammo: [...engine.ammo], ammoCap: engine.ammoCap,
      kit: [...engine.kit], weapon: engine.weapon, spell: engine.spell,
    }
  }

  #releaseInput(engine: Engine): void {
    engine.input.left = engine.input.right = engine.input.down = engine.input.jump = false
  }

  #enter(roomId: string, doorId?: string): boolean {
    const room = this.rooms.get(roomId)
    if (!room) return false
    const arrival = doorId === undefined ? undefined : room.doors.find(door => door.id === doorId)
    if (doorId !== undefined && !arrival) return false
    this.#bank()
    if (this.engine) this.#releaseInput(this.engine)
    // The room she is leaving is forgotten and the one she enters is built
    // fresh — even when it is the same room again (see `#forget`): the shell
    // never calls `leave()` on the way up to the island, it re-enters the
    // labyrinth at her last room, and that return is a fresh start too. A
    // room restored from a save keeps its engine until she first steps out.
    this.#forget()
    let engine = this.engines.get(roomId)
    if (!engine) {
      engine = new Engine({ ...copyLevel(room.level), interconnected: true })
      this.engines.set(roomId, engine)
    }
    Object.assign(engine, this.#stats, { ammo: [...this.#stats.ammo], kit: [...this.#stats.kit] })
    // Re-derive this room's barriers against the (persistent) kit that just
    // landed on it — without this, a freshly-constructed room's barriers seal
    // against the engine's still-empty class-field `kit` (the constructor's
    // load()→spawn()→applyBarriers() runs BEFORE the Object.assign above ever
    // reaches it), so a barrier whose attainment Wren already holds would stay
    // wrongly sealed on both a first visit and a revisit (M6 — a real bug).
    engine.applyBarriers()
    this.room = room
    this.engine = engine
    this.visited.add(roomId)
    this.#lastRoom.set(room.labyrinthId, roomId)
    this.#arrivalDoor = null
    this.#squares.reset()
    this.lastRelic = null
    this.#applyGates()
    if (arrival) {
      // Search beside the native destination cell so conjured blocks cannot
      // strand Wren inside stone on a return visit.
      const facing = arrival.col >= ROOM_COLS / 2 ? -1 : 1
      const candidates = [
        { col: arrival.col + facing, row: arrival.row },
        { col: arrival.col, row: arrival.row },
        { col: arrival.col - facing, row: arrival.row },
        room.level.player,
      ]
      const cell = candidates.find(candidate => !engine!.solidAt(candidate.col, candidate.row))
      if (cell) engine.arrive(cell, facing)
      this.#arrivalDoor = arrival.id
    } else this.#guardDoor()
    return true
  }

  /** The door Wren arrived through and has not yet stepped away from — the
   *  one door that must not take her straight back. */
  get arrivalDoor(): string | null { return this.#arrivalDoor }

  /** A door Wren is standing in when she is SET DOWN (a spawn, a retry, a
   *  respawn after a death) counts as her arrival door: every room's start
   *  cell is beside its way back, and touching a door means walking into it,
   *  never being placed in it. */
  #guardDoor(): void { this.#arrivalDoor = this.nearDoor()?.id ?? null }

  nearDoor(): RoomDoor | null {
    if (!this.room || !this.engine || this.engine.state !== 'playing') return null
    const player = this.engine.player
    const x = (player.x + player.w / 2) / TILE, y = (player.y + player.h / 2) / TILE
    // A sealed barrier can sit on a door's own cell (M6) — a door is never a
    // real destination while its cell is solid, exactly like standing inside
    // wand-cast stone would be.
    return this.room.doors
      .filter(door => !this.engine!.solidAt(door.col, door.row))
      .sort((a, b) => Math.hypot(a.col + 0.5 - x, a.row + 0.5 - y) - Math.hypot(b.col + 0.5 - x, b.row + 0.5 - y))
      .find(door => Math.abs(door.col + 0.5 - x) <= 1.25 && Math.abs(door.row + 0.5 - y) <= 0.8) ?? null
  }

  /** Equip an already-learned skill (§4.9's UseContext/useVerb read `weapon`/
   *  `spell` back off the getters below); banks immediately so the choice
   *  survives a death/leave without waiting for the next natural #bank(). */
  equip(id: CombatSkillId): boolean {
    const ok = this.engine?.equip(id) ?? false
    if (ok) this.#bank()
    return ok
  }

  /** Read-only surface for the shell (§4.9/M22): the live room's engine when
   *  one is active, else the banked journey-wide value — never a second
   *  source of truth, since #bank()/#enter() keep the two in lockstep. */
  get kit(): readonly CombatSkillId[] { return this.engine?.kit ?? this.#stats.kit }
  get weapon(): WeaponKind | null { return this.engine?.weapon ?? this.#stats.weapon }
  get spell(): SpellKind | null { return this.engine?.spell ?? this.#stats.spell }

  /** A door opens when its sigil is held and — for the way on — once this
   *  room's own key is in hand. The key is the room's; a fresh visit asks again. */
  canPass(door: RoomDoor): boolean {
    return this.has(door.requires) && (!door.keyed || this.engine?.doorOpen === true)
  }

  /** Why a shut door is shut, in the words the room says it. */
  lockMessage(door: RoomDoor): string {
    return this.has(door.requires) ? 'This room’s key opens this door.' : `${describeRequirement(door.requires)} opens this passage.`
  }

  /** The seated square Wren passes into this step, if any — reported once,
   *  then held until she steps away. An open square is passed by stepping
   *  into it, as a door is; a solid one (a stone in the wall, a brick) by
   *  walking against it a moment. `seated` maps each square of this room
   *  that leads in to its cell. */
  enteringSquare(seated: ReadonlyMap<string, Cell>, dt: number): string | null {
    if (!this.engine || !this.room) return null
    return this.#squares.step(this.engine, seated, dt)
  }

  useDoor(id?: string): DoorResult {
    if (!this.room || !this.engine || this.engine.state !== 'playing') return { kind: 'inactive', message: 'Enter a labyrinth to use its doors.' }
    const nearby = this.nearDoor()
    if (!nearby || (id !== undefined && nearby.id !== id)) return { kind: 'out-of-range', message: 'Stand beside a door, then press E.' }
    if (nearby.id === this.#arrivalDoor) return { kind: 'out-of-range', message: 'Step away from the arrival door before returning.' }
    if (!this.canPass(nearby)) return { kind: 'locked', message: this.lockMessage(nearby) }
    const target = this.rooms.get(nearby.targetRoomId)
    if (!target || !this.#enter(target.id, nearby.targetDoorId)) return { kind: 'inactive', message: 'This passage has no connected room.' }
    return { kind: 'travelled', message: target.level.name }
  }

  #applyGates(): void {
    if (!this.room || !this.engine) return
    for (const gate of this.room.gates) this.engine.setTile(gate.col, gate.row, this.has(gate.requires) ? EMPTY : WALL)
  }

  update(dt: number): void {
    const engine = this.engine, room = this.room
    if (!engine || !room) return
    this.#applyGates()
    const lives = engine.lives
    engine.update(dt)
    if (engine.lives < lives && engine.state === 'playing') this.#guardDoor()
    if (this.#arrivalDoor && this.nearDoor()?.id !== this.#arrivalDoor) this.#arrivalDoor = null
    if (engine.state !== 'playing') { this.#bank(); return }
    for (const relic of room.relics) {
      if (this.collected(relic.id) || !engine.rectOverlapsCell(engine.player, relic.col, relic.row)) continue
      this.grantRelic(relic)
    }
    this.#applyGates()
    this.#bank()
  }

  /** A new attempt in the current chamber keeps earned abilities and other rooms. */
  retryCurrent(): boolean {
    if (!this.engine) return false
    this.engine.lives = 3
    this.engine.spawn()
    this.#guardDoor()
    this.#applyGates()
    this.#bank()
    return true
  }
}
