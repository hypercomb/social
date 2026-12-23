// games/bubble/parts/parts-fixture.test.ts
//
// What the parts specs share: signing as the host signs text, a composition
// context, suppliers made from texts, a small world built from wave 1's
// meadow maps, the orchard fixture world the content checks pass, a boss
// room for each boss, and a maze. Not a test itself: vitest collects only *.spec.ts, and the
// build leaves *.test.ts out of the package.

import { createHash } from 'node:crypto'
import type { SectionLayout } from '../engine/types.js'
import { MEADOW_ROUNDS } from '../rounds/meadow.js'
import type { BossKind, MazeDefinition, RoundDefinition } from '../rounds/round-format.js'
import { ROUND_COLUMNS, ROUND_ROWS } from '../rounds/round-format.js'
import { ladderOf } from './content-check.js'
import type { ComposeContext } from './compose.js'
import { packKit } from './pack-kit.js'
import {
  canonicalPartText, type BossRoomSource, type MazeSource, type PartKind, type PartValue, type WorldFixedSource, type WorldPackSource, type WorldRow,
} from './parts-format.js'
import type { PartSupplier } from './parts-key.js'

/** SHA-256 over the text's UTF-8 bytes, as lower-case hex: what core's
 *  SignatureService.sign gives for the same text's bytes. */
export function signText(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

/** A composition context that signs as the host does and counts its signings. */
export function partsContext(): ComposeContext & { readonly signed: () => number } {
  let signed = 0
  return {
    kit: packKit,
    sign: async text => { signed++; return signText(text) },
    signMany: async texts => { signed += texts.length; return texts.map(signText) },
    signed: () => signed,
  }
}

/** A supplier of these texts. */
export function supplierOf(name: string, standing: PartSupplier['standing'], texts: readonly string[] | (() => Promise<readonly string[]>)): PartSupplier {
  return {
    name, label: name, path: standing === 'pack' ? name : null, standing,
    load: typeof texts === 'function' ? texts : async () => texts,
  }
}

/** A row's canonical text. */
export const textOf = <K extends PartKind>(kind: K, value: PartValue[K]): string => canonicalPartText(kind, value)
/** A place mark's text for a part's text. */
export const markOf = (partText: string, world: string, at: PartValue['place']['at']): string =>
  canonicalPartText('place', { part: signText(partText), world, at })

/** A five-slot section: two fixed slots, two easy, one hard, a task slot each drawn. */
export const MINI_SECTION: SectionLayout = {
  id: 'mini', name: 'Five rounds', slots: 5, fixed: [1, 5], tall: [], easy: [2, 3], hard: [4],
  gate: 5, challenge: null, wander: null, bonus: null, keepsakes: null, tasks: [2, 3, 4],
}
export const MINI_WORLD: WorldRow = { id: 'meadow', name: 'The Meadow', look: 'meadow', section: 'mini' }

/** The meadow's five wave 1 maps: slots 1 and 5, two easy, one hard. */
export const MINI_ROUNDS: { readonly fixed: Readonly<Record<number, RoundDefinition>>; readonly easy: readonly RoundDefinition[]; readonly hard: readonly RoundDefinition[] } = {
  fixed: { 1: MEADOW_ROUNDS[0], 5: MEADOW_ROUNDS[4] },
  easy: [MEADOW_ROUNDS[1], MEADOW_ROUNDS[2]],
  hard: [MEADOW_ROUNDS[3]],
}

/** The rows of one complete five-slot meadow: its section, its world row and
 *  order mark, and its rounds with their marks. */
export function miniWorldTexts(order = 1, world: WorldRow = MINI_WORLD, section: SectionLayout = MINI_SECTION): string[] {
  const worldText = textOf('world', world)
  const texts = [textOf('section', section), worldText, markOf(worldText, world.id, { kind: 'order', order })]
  for (const [slot, round] of Object.entries(MINI_ROUNDS.fixed)) {
    const text = textOf('round', round)
    texts.push(text, markOf(text, world.id, { kind: 'slot', slot: Number(slot) }))
  }
  for (const tier of ['easy', 'hard'] as const) {
    for (const round of MINI_ROUNDS[tier]) {
      const text = textOf('round', round)
      texts.push(text, markOf(text, world.id, { kind: 'tier', tier }))
    }
  }
  return texts
}

// ── the orchard fixture world ───────────────────────────────────────────

const INNER = ROUND_COLUMNS - 2

/** A ledge row: ten cells of ledge each side, open in the middle (columns
 *  11 to 20) so a bubble rises straight home. */
const OPEN_LEDGE = `#${'='.repeat(10)}${'.'.repeat(10)}${'='.repeat(10)}#`

/** A one-screen orchard round: walls, a floor, open ledges on rows 9, 17 and
 *  21, short ledges at both walls on row 13 (their lengths set by `shift`, 0
 *  to 15, so each map is its own), pests on the floor under the opening from
 *  column 11, the yellow bee at column 4, and the gathering point over the
 *  opening's left edge. */
export function fixtureScreen(id: string, pests: string, shift: number, extra: Partial<RoundDefinition> = {}): RoundDefinition {
  const map: string[] = []
  const left = 2 + (shift % 8)
  const right = 2 + Math.floor(shift / 8)
  for (let row = 0; row < ROUND_ROWS; row++) {
    if (row === ROUND_ROWS - 1) map.push('#'.repeat(ROUND_COLUMNS))
    else if (row === 9 || row === 17 || row === 21) map.push(OPEN_LEDGE)
    else if (row === 13) map.push(`#${'='.repeat(left)}${'.'.repeat(INNER - left - right)}${'='.repeat(right)}#`)
    else map.push(`#${'.'.repeat(INNER)}#`)
  }
  const floor = [...map[ROUND_ROWS - 2]]
  floor[4] = '1'
  ;[...pests].forEach((pest, index) => { floor[11 + index * 2] = pest })
  map[ROUND_ROWS - 2] = floor.join('')
  return { id, name: `Round ${id}`, world: 'orchard', kind: 'normal', map, gather: { col: 14, row: 5 }, ...extra }
}

/** Put a character at a cell. */
export const putCell = (round: RoundDefinition, col: number, row: number, character: string): RoundDefinition => ({
  ...round, map: round.map.map((line, index) => (index === row ? `${line.slice(0, col)}${character}${line.slice(col + 1)}` : line)),
})

/** A goal climb of `bands` screens: open ledges every four rows, the door at
 *  the top, hoppers on short ledges under the opening (so their bubbles rise
 *  home), a key on each band's lowest ledge or the jelly on the
 *  floor, as asked. */
export function fixtureClimb(id: string, bands: number, goal: 'keys' | 'carry'): RoundDefinition {
  const rows = bands * ROUND_ROWS
  const map: string[] = []
  const isLedge = (row: number): boolean => row > 1 && row < rows - 1 && (rows - 1 - row) % 4 === 0
  for (let row = 0; row < rows; row++) {
    if (row === rows - 1) map.push('#'.repeat(ROUND_COLUMNS))
    else if (isLedge(row)) map.push(OPEN_LEDGE)
    else map.push(`#${'.'.repeat(INNER)}#`)
  }
  const ledges = map.map((_, row) => row).filter(isLedge)
  let round: RoundDefinition = {
    id, name: `Climb ${id}`, world: 'orchard', kind: 'normal', map, goal, hurry: 90,
    gather: { col: 14, row: 6 }, gathers: Array.from({ length: bands }, (_, band) => ({ col: 14, row: band * ROUND_ROWS + 6 })),
  }
  round = putCell(round, 4, rows - 2, '1')
  round = putCell(round, 8, ledges[0] - 1, 'D')
  for (let band = 0; band < bands; band++) {
    const own = ledges.filter(row => Math.floor(row / ROUND_ROWS) === band && row < rows - 6)
    // Under the band's first ledge, short ledges a row above the next: two
    // hoppers on them, and in the top band a third between them, so three
    // float home to one point together.
    const perch = own[0] + 3
    const pests = band === 0 ? [12, 15, 17] : [12, 17]
    for (const col of pests) round = putCell(putCell(putCell(round, col, perch, '='), col + 1, perch, '='), col, perch - 1, 'h')
    if (goal === 'keys') round = putCell(round, 4, own[own.length - 1] - 1, '+')
  }
  if (goal === 'carry') round = putCell(round, 15, rows - 2, 'J')
  return round
}

const SLOT_15 = putCell(fixtureScreen('orchard-15', 'hah', 1), 24, ROUND_ROWS - 2, '^')
export const FIXTURE_FIXED: WorldFixedSource = {
  fixed: {
    1: fixtureScreen('orchard-1', 'aaa', 2),
    5: fixtureScreen('orchard-5', 'hhaa', 3, { special: 'stinger' }),
    10: fixtureClimb('orchard-10', 3, 'carry'),
    15: SLOT_15,
    20: fixtureClimb('orchard-20', 4, 'keys'),
  },
  bonus: [],
  gem: null,
  ladder: ladderOf(1),
  offer: { item: 'wings', price: 6, world: 'orchard' },
}
export const FIXTURE_EASY: readonly RoundDefinition[] = Array.from({ length: 14 }, (_, index) => fixtureScreen(`orchard-easy-${index}`, 'aah', index))
export const FIXTURE_HARD: readonly RoundDefinition[] = Array.from({ length: 16 }, (_, index) => fixtureScreen(`orchard-hard-${index}`, 'hahah', index))


/** The fixture world as one pack. */
export const FIXTURE_PACK: WorldPackSource = { ...FIXTURE_FIXED, easy: FIXTURE_EASY, hard: FIXTURE_HARD }

// ── a boss room and a maze ──────────────────────────────────────────────

/** A boss room for `kind`: ledges on rows 9, 13, 17 and 21 across the middle,
 *  the bees on the floor, the gathering point on row 3 (in the storm cloud's
 *  band, above the hornet's lowest), and the `@` over column `at` on row 6
 *  (a ground boss lands on the row 9 ledge; the caterpillar's trail runs left
 *  of it). */
export function bossRoomFixture(world: string, kind: BossKind, at = kind === 'caterpillar' ? 26 : 22, extra: Partial<RoundDefinition> = {}): BossRoomSource {
  const map: string[] = []
  for (let row = 0; row < ROUND_ROWS; row++) {
    if (row === ROUND_ROWS - 1) { map.push('#'.repeat(ROUND_COLUMNS)); continue }
    let inner = '.'.repeat(INNER)
    if (row === 9 || row === 13 || row === 17 || row === 21) inner = `${'.'.repeat(4)}${'='.repeat(22)}${'.'.repeat(4)}`
    if (row === ROUND_ROWS - 2) inner = `...1${'.'.repeat(22)}2...`
    if (row === 6) inner = `${'.'.repeat(at - 1)}@${'.'.repeat(INNER - at)}`
    map.push(`#${inner}#`)
  }
  const room: RoundDefinition = { id: `${world}-boss`, name: 'The fixture hall', world: world as RoundDefinition['world'], kind: 'boss', bossKind: kind, map, gather: { col: 15, row: 3 }, ...extra }
  return { world, class: 'main', room }
}

/** The meadow maze engine/maze.spec.ts plays: 32 steps and 2 doors to the treasure. */
export const FIXTURE_MAZE_MAP: readonly string[] = Object.freeze([
  '..*...#...$', '.####.#.###', '...a#...#*.', '###.#####..', '*.......#.#', '.#######..#', '...*.#a...#', '####.#.####', '@....#..*..',
])
export const FIXTURE_MAZE: MazeSource = {
  world: 'meadow',
  maze: { id: 'meadow-maze', name: 'Clover Comb', world: 'meadow', map: [...FIXTURE_MAZE_MAP], clock: 45 } satisfies MazeDefinition,
}
