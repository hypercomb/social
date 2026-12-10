import { LIFE_FULL } from '../engine/constants.js'
import { BRICK, WALL, fromAscii, type Cell, type CombatSkillId, type LevelDef } from './room-format.js'

// NES terrain is two bytes per row, twelve rows per room:
// https://datacrystal.tcrf.net/wiki/Solomon%27s_Key/ROM_map
export const ROOM_COLS = 16
export const ROOM_ROWS = 12

export type SigilRequirement =
  | { kind: 'triangle'; point?: number; count?: number }
  | { kind: 'hexagon' }
  | { kind: 'star' }
  | { kind: 'all'; requirements: SigilRequirement[] }

export interface RoomDoor extends Cell {
  id: string
  targetRoomId: string
  targetDoorId: string
  requires?: SigilRequirement
  /** Shut until this room's own key is taken — the way ON. The way back never waits on a key. */
  keyed?: boolean
}
export interface RoomRelic extends Cell { id: string; kind: 'triangle' | 'hexagon' | 'star'; point?: number; lore?: string }
export interface RoomGate extends Cell { requires: SigilRequirement }
export interface RoomDef {
  id: string
  labyrinthId: string
  depth: number
  level: LevelDef
  doors: RoomDoor[]
  relics: RoomRelic[]
  gates: RoomGate[]
}
export interface LabyrinthDef {
  id: string
  name: string
  description: string
  entryRoomId: string
  requires?: SigilRequirement
  /** Collecting this labyrinth's final relic marks it explored. */
  goalRelicId: string
  color: string
}
export function roomTopology(room: RoomDef): string {
  const requirement = (value?: SigilRequirement): unknown => !value ? null : value.kind === 'all'
    ? ['all', value.requirements.map(requirement)] : value.kind === 'triangle' ? ['triangle', value.point ?? null, value.count ?? null] : [value.kind]
  return JSON.stringify([
    room.id, room.labyrinthId, room.depth,
    [...room.doors].sort((a, b) => a.id.localeCompare(b.id)).map(d => [d.id, d.col, d.row, d.targetRoomId, d.targetDoorId, requirement(d.requires), d.keyed ?? false]),
    [...room.relics].sort((a, b) => a.id.localeCompare(b.id)).map(r => [r.id, r.col, r.row, r.kind, r.point ?? null]),
    [...room.gates].sort((a, b) => a.row - b.row || a.col - b.col).map(g => [g.col, g.row, requirement(g.requires)]),
  ])
}
export const NPC_RELICS: readonly RoomRelic[] = [{ id: 'mira-dawn-triangle', kind: 'triangle', point: 0, col: 0, row: 0 }]

/** A room square's name, as the hive names it: every square of a room is one
 *  of its child layers (tile-surface.ts). */
export function squareName(col: number, row: number): string {
  return `cell-${String(col).padStart(2, '0')}-${String(row).padStart(2, '0')}`
}

/** A square as an entrance of the labyrinth place: `<room id>.<square>`.
 *  Being an entrance is a mark, never a kind (jwize, 2026-09-22: "whatever
 *  you decide becomes an entrance becomes an entrance" — a picture on the
 *  wall you look into and then go right into): ANY square of any room can
 *  have a place seated behind it. */
export function squareEntrance(roomId: string, cell: Cell): string {
  return `${roomId}.${squareName(cell.col, cell.row)}`
}

export function describeRequirement(requirement?: SigilRequirement): string {
  if (!requirement) return 'Open passage'
  if (requirement.kind === 'all') return requirement.requirements.map(describeRequirement).join(' + ')
  if (requirement.kind === 'hexagon') return 'Central hexagon'
  if (requirement.kind === 'star') return 'Complete Star of David'
  if (requirement.point !== undefined) return `Triangle ${requirement.point + 1}`
  return `${requirement.count ?? 1} triangle${(requirement.count ?? 1) === 1 ? '' : 's'}`
}

/** Remade rooms take a new id: a room is seeded into the hive ONCE and never
 *  overwritten (tile-surface.ts), so only a new id reaches a hive that already
 *  holds the first edition — whose layer stays exactly where it is. */
const EDITION = 'ii'
export function roomId(labyrinthId: string, suffix: string): string { return `${labyrinthId}-${suffix}-${EDITION}` }

export const LABYRINTHS: LabyrinthDef[] = [
  { id: 'sunseed', name: 'Sunseed Rooms', description: 'Find two more points and the central hexagon.', entryRoomId: roomId('sunseed', 'porch'), requires: { kind: 'triangle', point: 0 }, goalRelicId: 'sunseed-center', color: '#efbd58' },
  { id: 'tideglass', name: 'Tideglass Rooms', description: 'Find the remaining points to assemble your star.', entryRoomId: roomId('tideglass', 'porch'), requires: { kind: 'all', requirements: [{ kind: 'hexagon' }, { kind: 'triangle', point: 1 }, { kind: 'triangle', point: 2 }] }, goalRelicId: 'tideglass-point-5', color: '#58c5c5' },
  { id: 'starbloom', name: 'Pyramid of Accord', description: 'Open the star passages and reach the heart of the pyramid.', entryRoomId: roomId('starbloom', 'porch'), requires: { kind: 'star' }, goalRelicId: 'starbloom-heart', color: '#b693ed' },
]

// ── the rooms ────────────────────────────────────────────────────────────
//
// Every room is drawn by hand, never stamped from one template (jwize,
// 2026-09-22: "when you break bricks there's never anything behind them …
// we have to make it more dynamic and exciting, fought out levels rather
// than boring walkthroughs"). Each room has its own idea, a key the way on
// waits for, foes that make you fight for it, and things buried in its
// stone. A room is two layers laid cell for cell:
//
//   art   — terrain, foes and pickups in the `fromAscii` legend (room-format.ts),
//           plus the marks only a labyrinth room carries:
//             < return   > deeper   ^ fold   ! home   ? loop      (doors)
//             * the room's relic
//             | a shrine gate — stone until its sigil is held
//             : an empty square hiding a make-then-break find
//   finds — what the room hides, in the same legend. A pickup over a brick
//           is buried in it: break the brick. Over `.` it is a wand secret:
//           cast into the empty square. Over `:` it is the classic Solomon
//           find: the first cast walls it in, and breaking that brick pays.

const DOOR_MARKS: Readonly<Record<string, string>> = { '<': 'return', '>': 'deeper', '^': 'fold', '!': 'home', '?': 'loop' }
/** The way ON waits for the room's key; the way back never does. */
const KEYED_DOORS: ReadonlySet<string> = new Set(['deeper', 'home'])
const THEMES: Readonly<Record<string, string>> = { sunseed: 'sandstone', tideglass: 'verdant', starbloom: 'crystal' }

type RoomSuffix = 'porch' | 'steps' | 'loft' | 'heart'
interface RoomPlan {
  readonly name: string
  readonly depth: number
  readonly art: readonly string[]
  readonly finds?: readonly string[]
  /** Barrier cells (drawn as `.`): stone until their skill is in the kit. */
  readonly barriers?: readonly { readonly col: number; readonly row: number; readonly needs: CombatSkillId }[]
  /** Starting sand; a full meter when absent. */
  readonly life?: number
}
interface DrawnRoom {
  readonly room: RoomDef
  readonly doors: ReadonlyMap<string, Cell>
  readonly relic: Cell | null
  readonly gates: readonly Cell[]
  readonly keyed: boolean
}

function drawRoom(labyrinthId: string, suffix: RoomSuffix, plan: RoomPlan): DrawnRoom {
  const id = roomId(labyrinthId, suffix)
  if (plan.art.length !== ROOM_ROWS || plan.art.some(line => line.length !== ROOM_COLS)) throw new Error(`${id} is not drawn ${ROOM_COLS}×${ROOM_ROWS}`)
  const doors = new Map<string, Cell>(), gates: Cell[] = [], deep = new Set<number>()
  const relics: Cell[] = []
  const terrain = plan.art.map((line, row) => [...line].map((mark, col) => {
    const door = DOOR_MARKS[mark]
    if (door) { doors.set(door, { col, row }); return '.' }
    if (mark === '*') { relics.push({ col, row }); return '.' }
    if (mark === '|') { gates.push({ col, row }); return '#' }
    if (mark === ':') { deep.add(row * ROOM_COLS + col); return '.' }
    return mark
  }).join(''))
  const level = fromAscii(plan.name, terrain, { barriers: plan.barriers?.map(barrier => ({ ...barrier })) })
  for (const find of plan.finds ? fromAscii(plan.name, [...plan.finds]).items : []) {
    const at = find.row * ROOM_COLS + find.col
    if (level.tiles[at] === WALL) throw new Error(`${id} buries a ${find.kind} in stone at ${find.col},${find.row}`)
    if (level.tiles[at] === BRICK) level.items.push({ ...find, hidden: true })
    else level.items.push({ ...find, hidden: true, secret: true, ...(deep.has(at) ? { deep: true } : {}) })
  }
  const door = doors.get('deeper') ?? doors.get('home') ?? level.player
  return {
    room: {
      id, labyrinthId, depth: plan.depth,
      level: { ...level, door: { ...door }, lifeStart: plan.life ?? LIFE_FULL, theme: THEMES[labyrinthId], interconnected: true },
      doors: [], relics: [], gates: [],
    },
    doors, relic: relics[0] ?? null, gates, keyed: level.items.some(item => item.kind === 'key'),
  }
}

function join(a: DrawnRoom, aId: string, b: DrawnRoom, bId: string, requires?: SigilRequirement): void {
  const door = (from: DrawnRoom, id: string, to: DrawnRoom, toId: string): RoomDoor => {
    const cell = from.doors.get(id)
    if (!cell) throw new Error(`${from.room.id} has no ${id} door drawn`)
    return { ...cell, id, targetRoomId: to.room.id, targetDoorId: toId, requires, ...(from.keyed && KEYED_DOORS.has(id) ? { keyed: true } : {}) }
  }
  a.room.doors.push(door(a, aId, b, bId))
  b.room.doors.push(door(b, bId, a, aId))
}

/** What each labyrinth asks at its thresholds: on from the porch, in to the
 *  heart (the loft's door and the fold alike), home from the heart, and the
 *  porch's shrine gate. */
const WAYS: Readonly<Record<string, { onward: SigilRequirement; inward: SigilRequirement; home: SigilRequirement; gate: SigilRequirement }>> = {
  sunseed: { onward: { kind: 'triangle', point: 1 }, inward: { kind: 'triangle', point: 2 }, home: { kind: 'hexagon' }, gate: { kind: 'triangle', point: 1 } },
  tideglass: { onward: { kind: 'triangle', point: 3 }, inward: { kind: 'triangle', point: 4 }, home: { kind: 'star' }, gate: { kind: 'hexagon' } },
  starbloom: { onward: { kind: 'star' }, inward: { kind: 'star' }, home: { kind: 'star' }, gate: { kind: 'star' } },
}

const RELICS: Readonly<Record<string, Partial<Record<RoomSuffix, Omit<RoomRelic, 'col' | 'row'>>>>> = {
  sunseed: {
    porch: { id: 'sunseed-point-1', kind: 'triangle', point: 1, lore: 'The terrace kept this point. The steps above hold another.' },
    steps: { id: 'sunseed-point-2', kind: 'triangle', point: 2, lore: 'The high fold returns through the garden. Its center opens Tideglass.' },
    heart: { id: 'sunseed-center', kind: 'hexagon', lore: 'A star needs a heart. Join this center with your first three points at Tideglass.' },
  },
  tideglass: {
    porch: { id: 'tideglass-point-3', kind: 'triangle', point: 3, lore: 'Moonlit glass carries the fourth point. Follow the steps upward.' },
    steps: { id: 'tideglass-point-4', kind: 'triangle', point: 4, lore: 'The last point sleeps in the garden beyond the fold.' },
    heart: { id: 'tideglass-point-5', kind: 'triangle', point: 5, lore: 'Six points around one heart: the Pyramid of Accord now hears your star.' },
  },
  starbloom: {
    heart: { id: 'starbloom-heart', kind: 'star', lore: 'Every path has a way home. The pyramid is awake.' },
  },
}

const ROOM_PLANS: Readonly<Record<string, Readonly<Record<RoomSuffix, RoomPlan>>>> = {
  sunseed: {
    // The terrace goblin guards the first point. Break the terrace from the
    // step beneath it and the goblin walks into the gap to its ruin; climb
    // through, and the high shelf's left end keeps the inscription's find.
    porch: {
      name: 'The Sun Porch', depth: 0,
      art: [
        '################',
        '#.........#....#',
        '#:........#....#',
        '#BB.......#K...#',
        '#..V......#BB..#',
        '#..B......#....#',
        '#.B...g..*#....#',
        '#..BBBBBBB#..BB#',
        '#.........#....#',
        '#......BB.|....#',
        '#?PA......|...>#',
        '################',
      ],
      finds: [
        '................',
        '................',
        '.J..............',
        '................',
        '..............u.',
        '................',
        '..b.............',
        '......f.........',
      ],
    },
    // Two goblins hold the floor and the key is buried in their pedestal.
    // They charge on sight: crush the first where it runs, break the pedestal,
    // and the second comes for you through the gap. The point waits up the
    // stair, and the fold runs from the high ledge to the garden.
    steps: {
      name: 'Amber Steps', depth: 1,
      art: [
        '################',
        '#..............#',
        '#.......S*....^#',
        '#......BBBB.BBB#',
        '#..............#',
        '#.....B........#',
        '#..............#',
        '#....B.........#',
        '#..............#',
        '#...B..........#',
        '#<P......g.B.g>#',
        '################',
      ],
      finds: [
        '................',
        '................',
        '...........j....',
        '................',
        '................',
        '................',
        '................',
        '.....b..........',
        '................',
        '....u...........',
        '...........K....',
      ],
    },
    // The key sits in a sealed brick well with a sparkball loose inside it.
    // Open the wall, catch the ball in the gap, and break out the far side.
    loft: {
      name: 'The Turning Loft', depth: 2,
      art: [
        '################',
        '#..............#',
        '#...BBBBBB.....#',
        '#...B....B.....#',
        '#...B..k.B.....#',
        '#...B....B.....#',
        '#...B....B..E..#',
        '#<P.B.K..B.BBBB#',
        '#BBBBBBBBB.....#',
        '#..............#',
        '#......h......>#',
        '################',
      ],
      finds: [
        '................',
        '..............J.',
        '......F.........',
        '................',
        '................',
        '.........t......',
        '................',
        '................',
        '..b.............',
      ],
    },
    // A gargoil walks the tier and a ghost the high air. Climb to the tier's
    // edge from below, and when the gargoil stops there to scan, conjure on
    // it — its tomb is your stair. The key waits where it walked; the
    // hexagon waits under the ghost.
    heart: {
      name: 'The Hexagon Garden', depth: 1,
      art: [
        '################',
        '#...........:..#',
        '#$......h......#',
        '###...*........#',
        '#^...BBBB......#',
        '#BB............#',
        '#..K.r.........#',
        '#..BBBBBBB.....#',
        '#.........B....#',
        '#..........B...#',
        '#<P...........!#',
        '################',
      ],
      finds: [
        '................',
        '............J...',
        '................',
        '................',
        '.......t........',
        '................',
        '................',
        '........j.......',
        '................',
        '...........b....',
      ],
      barriers: [{ col: 2, row: 2, needs: 'ember' }],
    },
  },
  tideglass: {
    // A ghost sweeps each floor of the hall, smashing any stone in its way —
    // and whatever that stone held rolls out for you. Crush the low ghost as
    // it hunts, take the point, climb to the upper hall and meet the other.
    porch: {
      name: 'Tideglass Landing', depth: 0,
      art: [
        '################',
        '#..............#',
        '#:.............#',
        '#BBB...........#',
        '#...B..........#',
        '#.K...B..B...h.#',
        '#BBBBBBBBBBB...#',
        '#...........B..#',
        '#..............#',
        '#......*.....B.#',
        '#?P....B...h..>#',
        '################',
      ],
      finds: [
        '................',
        '................',
        '.J..............',
        '..............F.',
        '................',
        '......J..b......',
        '................',
        '................',
        '................',
        '................',
        '.......t........',
      ],
    },
    // A turret in the west wall fires along the middle of the stair. Wait for
    // a bolt to pass, step into the line, and wall it off behind you. The key
    // is in the high ledge itself: break it and fall through with it.
    steps: {
      name: 'The Glass Steps', depth: 1,
      art: [
        '################',
        '#..............#',
        '#........Q..*.^#',
        '#.......BBBBBBB#',
        '#..............#',
        '#......B.......#',
        '#n.............#',
        '#.....B........#',
        '#..............#',
        '#....B.........#',
        '#<P.........g.>#',
        '################',
      ],
      finds: [
        '................',
        '................',
        '...j............',
        '........b..K..J.',
        '................',
        '................',
        '................',
        '................',
        '................',
        '.....u..........',
      ],
    },
    // Two gargoils walk two tiers. Each stops to scan at its edge — crush
    // each from below, and climb the tombs you leave.
    loft: {
      name: 'Moonlit Loft', depth: 2,
      art: [
        '################',
        '#..............#',
        '#.............>#',
        '#..........BBBB#',
        '#....K..r......#',
        '#....BBBBB.....#',
        '#.........B....#',
        '#.......r......#',
        '#.......BBBB...#',
        '#...........BB.#',
        '#<P...H........#',
        '################',
      ],
      finds: [
        '................',
        '.............J..',
        '................',
        '................',
        '................',
        '......b.........',
        '................',
        '................',
        '.........F......',
        '............t...',
      ],
    },
    // Two goblins pace the garden's terrace between its bumpers. Break the
    // terrace from the step below and both walk into the gap in turn — the
    // key was in the stone you broke. Then the point, under the ghost.
    heart: {
      name: 'Six-Point Garden', depth: 1,
      art: [
        '################',
        '#.......h......#',
        '#......*.......#',
        '#^.....BB......#',
        '#BB............#',
        '#........B...:.#',
        '#.B.g.....g.B..#',
        '#.BBBBBBBBBBB..#',
        '#..............#',
        '#.....BB.......#',
        '#<P...........!#',
        '################',
      ],
      finds: [
        '................',
        '................',
        '.............j..',
        '................',
        '................',
        '.............F..',
        '............b...',
        '......K.........',
        '................',
        '.......t........',
      ],
    },
  },
  starbloom: {
    // A goblin rushes you at the door; a dragon holds the tier above and
    // turns wherever you go. Draw it to the edge from below and crush it.
    // The key is nowhere to be seen: take the bell, and its fairy drifts to
    // the square the wand must find.
    porch: {
      name: 'Starbloom Landing', depth: 0,
      art: [
        '################',
        '#..............#',
        '#..............#',
        '#>:............#',
        '#BBBBB.........#',
        '#.....a........#',
        '#...BBBBBBB....#',
        '#..........BB..#',
        '#..............#',
        '#............B.#',
        '#?P...b..g.....#',
        '################',
      ],
      finds: [
        '................',
        '................',
        '................',
        '..J.............',
        '................',
        '........K.......',
        '.....t..........',
        '...........f....',
        '................',
        '.............j..',
      ],
    },
    // Two turrets cross the stair, one from each wall, and every bolt
    // smashes the brick it meets. Step into each line behind a bolt and wall
    // it off; the west turret digs the key out of the ledge for you.
    steps: {
      name: 'Violet Steps', depth: 1,
      art: [
        '################',
        '#..............#',
        '#...........^.>#',
        '#..........BBBB#',
        '#n.......B.....#',
        '#.....BBBBB....#',
        '#.............n#',
        '#....B.........#',
        '#..............#',
        '#...B..........#',
        '#<P.......g....#',
        '################',
      ],
      finds: [
        '................',
        '.............j..',
        '................',
        '................',
        '.........K......',
        '......u.........',
        '................',
        '................',
        '................',
        '....b...........',
      ],
    },
    // Two goblins below; above, a ghost tunnels through the gallery's
    // stones, and what it breaks open is yours — the key, and a life.
    loft: {
      name: 'The Folded Loft', depth: 2,
      art: [
        '################',
        '#.:............#',
        '#>.............#',
        '#BBB...........#',
        '#....B.BB.B..h.#',
        '#BBBBBBBBBBB...#',
        '#..............#',
        '#...........B..#',
        '#..............#',
        '#............B.#',
        '#<P.....g...g..#',
        '################',
      ],
      finds: [
        '................',
        '..J.............',
        '................',
        '................',
        '.....F.K..+.....',
        '................',
        '................',
        '................',
        '................',
        '.............b..',
      ],
    },
    // The star lies in a sealed well with a sparkball loose inside; two
    // goblins guard the floor. The key home is the classic find: an empty
    // square by the door that the wand walls in and breaks open.
    heart: {
      name: 'The Starbloom Heart', depth: 1,
      art: [
        '################',
        '#..........h...#',
        '#.............$#',
        '#......BBBBBB###',
        '#......B....B..#',
        '#^.....B.k..B..#',
        '#BB....B.*..B..#',
        '#...BBBBBBBBB..#',
        '#..............#',
        '#..B...........#',
        '#<P...g...g..:!#',
        '################',
      ],
      finds: [
        '................',
        '................',
        '................',
        '.........F......',
        '................',
        '................',
        '................',
        '.....t..........',
        '................',
        '...b............',
        '.............K..',
      ],
      barriers: [{ col: 13, row: 2, needs: 'hold' }],
    },
  },
}


function buildRooms(): RoomDef[] {
  const all: RoomDef[] = []
  for (const labyrinth of LABYRINTHS) {
    const plans = ROOM_PLANS[labyrinth.id], ways = WAYS[labyrinth.id]
    const drawn = {
      porch: drawRoom(labyrinth.id, 'porch', plans.porch),
      steps: drawRoom(labyrinth.id, 'steps', plans.steps),
      loft: drawRoom(labyrinth.id, 'loft', plans.loft),
      heart: drawRoom(labyrinth.id, 'heart', plans.heart),
    }
    const { porch, steps, loft, heart } = drawn
    join(porch, 'deeper', steps, 'return', ways.onward)
    join(steps, 'deeper', loft, 'return')
    join(loft, 'deeper', heart, 'return', ways.inward)
    join(heart, 'home', porch, 'loop', ways.home)
    // A second route cuts between depths: the maze is a graph, not a level list.
    join(steps, 'fold', heart, 'fold', ways.inward)
    for (const suffix of ['porch', 'steps', 'loft', 'heart'] as const) {
      const room = drawn[suffix], relic = RELICS[labyrinth.id]?.[suffix]
      if (!!relic !== !!room.relic) throw new Error(`${room.room.id} draws ${room.relic ? 'a relic nobody names' : `no square for ${relic?.id}`}`)
      if (relic && room.relic) room.room.relics.push({ ...relic, ...room.relic })
      for (const gate of room.gates) room.room.gates.push({ ...gate, requires: ways.gate })
      all.push(room.room)
    }
  }
  return all
}

export const ROOMS: RoomDef[] = buildRooms()

/** Adds a participant's labyrinth — its definition and its rooms — under
 *  new ids (story-addons.ts reads and checks them first). Refused whole
 *  when the labyrinth's id or any room's is taken. */
export function registerLabyrinth(definition: LabyrinthDef, rooms: readonly RoomDef[]): boolean {
  if (LABYRINTHS.some(labyrinth => labyrinth.id === definition.id)) return false
  if (rooms.some(room => room.labyrinthId !== definition.id || ROOMS.some(known => known.id === room.id))) return false
  LABYRINTHS.push(definition)
  ROOMS.push(...rooms)
  return true
}
