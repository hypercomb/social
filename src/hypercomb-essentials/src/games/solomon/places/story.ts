/** The story table: the one reshuffle surface (`STORY`), and the one set of
 *  reveal/progress boards (`STORY_BOARDS`) every attainment in `attainments.ts`
 *  flies into. Pure content; the only imports are types and the seat rows of
 *  the newer ways in and scenes. A `StoryBoard`'s
 *  `slots` are DATA, not code — moving a piece from one board to another, or
 *  changing what fills a slot, never touches a renderer. */

import type { StorySeat } from './place.js'
import type { StoryWhen } from './story-when.js'
import type { TreasureKind } from './look-words.js'
import { ISLAND_WAY_SEATS } from './island-ways.js'
import { SCENE_STORY } from './scenes.js'

export const ROOT_PLACE = 'island'

/** The only reshuffle surface. Rows are relations ("place P sits in entrance
 *  E"), grouped by the part (the entrance), never by the parent. */
const seats: StorySeat[] = [
  { entrance: 'island/dawn-shrine',        place: 'labyrinth', arrive: 'sunseed' },
  { entrance: 'island/tide-shrine',        place: 'labyrinth', arrive: 'tideglass' },
  { entrance: 'island/pyramid-shrine',     place: 'labyrinth', arrive: 'starbloom' },
  { entrance: 'island/wayfarer-cavern',    place: 'wet-steps' },
  { entrance: 'wet-steps/stairs-down',     place: 'cistern' },
  { entrance: 'cistern/stairs-down',       place: 'spring-heart' },
  { entrance: 'island/highland-cavern',    place: 'hall-of-hours' },
  { entrance: 'hall-of-hours/stairs-down', place: 'six-roads' },
  { entrance: 'six-roads/stairs-down',     place: 'accord-sanctum' },
  { entrance: 'island/chandler-door',      place: 'chandler-house' },
  { entrance: 'chandler-house/trapdoor',   place: 'chandler-cellar' },
  { entrance: 'island/valley-grove',       place: 'greenwood' },
  { entrance: 'greenwood/old-hollow',      place: 'hollow-grove' },
  { entrance: 'greenwood/root-cave',       place: 'root-run' },
  { entrance: 'root-run/deeper',           place: 'the-burrow' },
  { entrance: 'greenwood/burrow',          place: 'the-burrow' },
  { entrance: 'the-burrow/deeper',         place: 'undercroft' },
  { entrance: 'undercroft/stair-down',     place: 'the-sump' },
  // Entrances are marks, never kinds: whatever a seat names leads in. These
  // five are examples of things that are not doors — a signpost, a tablet on
  // a cave wall, a stone in a room's wall, a patch of open air.
  { entrance: 'island/valley-east-sign',   place: 'greenwood' },
  { entrance: 'greenwood/pond-sign',       place: 'hollow-grove' },
  { entrance: 'wet-steps/drip-line',       place: 'greenwood' },
  { entrance: 'labyrinth/sunseed-porch-ii.cell-00-02', place: 'greenwood' },
  { entrance: 'labyrinth/sunseed-porch-ii.cell-14-02', place: 'hollow-grove' },
  // Hexwright: the Tower behind its island door, then the newer ways in and
  // the picture scenes, always after every older seat.
  { entrance: 'island/hexwright-tower',    place: 'hexwright-tower' },
  ...ISLAND_WAY_SEATS,
  ...SCENE_STORY,
]
export const STORY: readonly StorySeat[] = seats

/** A story add-on's seats, once read and checked (story-addons.ts) — they
 *  join the one story, and every reader of `STORY` sees them. */
export function registerSeats(list: readonly StorySeat[]): void { seats.push(...list) }

export type StorySlotLook = TreasureKind | 'triangle' | 'hexagon' | 'star' | 'socket' | 'place' | 'task' | 'plot' | 'memory'

export interface StorySlot {
  readonly id: string
  readonly name: string
  readonly look: StorySlotLook
  readonly fills: StoryWhen
  /** absent = always shown */
  readonly shows?: StoryWhen
  readonly hint?: string | { readonly text: string; readonly when: StoryWhen }
  /** the attainment id whose reveal flies into this slot */
  readonly attainment?: string
}

export interface StoryBoard {
  readonly id: string
  readonly title: string
  readonly kind: 'relics' | 'items' | 'knowledge' | 'places' | 'tasks' | 'contributions'
  readonly shows?: StoryWhen
  readonly slots: readonly StorySlot[]
}

// Sigil pieces: the six triangle points, the hexagon and the star, each
// filled the instant `journey.has(...)` holds (a `piece:` attainment, §
// attainments.ts). One board; a shrine's own socket state is tracked
// separately by RpgOverworld (`filledSockets`), never mirrored here.
const RELIC_SLOTS: readonly StorySlot[] = [
  { id: 'triangle:0', name: 'Dawn triangle', look: 'triangle', fills: { has: { kind: 'triangle', point: 0 } }, attainment: 'piece:triangle:0' },
  { id: 'triangle:1', name: 'Tide triangle', look: 'triangle', fills: { has: { kind: 'triangle', point: 1 } }, attainment: 'piece:triangle:1' },
  { id: 'triangle:2', name: 'Root triangle', look: 'triangle', fills: { has: { kind: 'triangle', point: 2 } }, attainment: 'piece:triangle:2' },
  { id: 'triangle:3', name: 'Ember triangle', look: 'triangle', fills: { has: { kind: 'triangle', point: 3 } }, attainment: 'piece:triangle:3' },
  { id: 'triangle:4', name: 'Wind triangle', look: 'triangle', fills: { has: { kind: 'triangle', point: 4 } }, attainment: 'piece:triangle:4' },
  { id: 'triangle:5', name: 'Dusk triangle', look: 'triangle', fills: { has: { kind: 'triangle', point: 5 } }, attainment: 'piece:triangle:5' },
  { id: 'hexagon', name: 'Heart hexagon', look: 'hexagon', fills: { has: { kind: 'hexagon' } }, attainment: 'piece:hexagon' },
  { id: 'star', name: 'Star of David', look: 'star', fills: { has: { kind: 'star' } }, attainment: 'piece:star' },
]

// Treasures: the two cavern crystals, the four grants a chest reads into the
// journal (map/lodestone × two caverns, one keepsake), the island's three
// caches, and the grove's one note-and-feather chest.
const ITEM_SLOTS: readonly StorySlot[] = [
  { id: 'spring-crystal', name: 'Spring crystal', look: 'gem', fills: { knows: 'wayfarer-spring' }, attainment: 'item:spring-crystal',
    hint: { text: 'Light the braziers bloom, sun, then rain, in the Spring Heart.', when: { done: 'spring-heart/tablet:way-home' } } },
  { id: 'accord-crystal', name: 'Accord crystal', look: 'gem', fills: { knows: 'highland-accord' }, attainment: 'item:accord-crystal',
    hint: { text: 'The seal beneath the sanctum opens on six casts, not a key.', when: { done: 'accord-sanctum/tablet:six-plates' } } },
  { id: 'map-wayfarer-cavern', name: 'Map of Wayfarer Cavern', look: 'map', fills: { knows: 'map:wayfarer-cavern' }, attainment: 'item:map-wayfarer-cavern' },
  { id: 'map-highland-cavern', name: 'Climber’s map', look: 'map', fills: { knows: 'map:highland-cavern' }, attainment: 'item:map-highland-cavern' },
  { id: 'lodestone-wayfarer-cavern', name: 'Lodestone', look: 'lodestone', fills: { knows: 'lodestone:wayfarer-cavern' }, attainment: 'item:lodestone-wayfarer-cavern' },
  { id: 'lodestone-highland-cavern', name: 'Lodestone', look: 'lodestone', fills: { knows: 'lodestone:highland-cavern' }, attainment: 'item:lodestone-highland-cavern' },
  { id: 'keepsake-lantern', name: 'Wenna’s lantern', look: 'lantern', fills: { knows: 'keepsake:lantern' }, attainment: 'item:keepsake-lantern' },
  { id: 'court-cache', name: 'Brickwright’s coffer', look: 'coins', fills: { done: 'island/cache:court-cache' }, attainment: 'item:court-cache' },
  { id: 'pond-cache', name: 'Stone-Ferry chest', look: 'feather', fills: { done: 'island/cache:pond-cache' }, attainment: 'item:pond-cache' },
  { id: 'nook-cache', name: 'Hidden nook', look: 'gem', fills: { done: 'island/cache:nook-cache' }, attainment: 'item:nook-cache' },
  { id: 'hollow-grove-pool-chest', name: 'Gatherer’s list', look: 'note', fills: { done: 'hollow-grove/chest:pool-chest' }, attainment: 'item:hollow-grove-pool-chest' },
]

const KNOWLEDGE_SLOTS: readonly StorySlot[] = [
  { id: 'wet-steps-drip-line', name: 'The Drip-Line', look: 'memory', fills: { knows: 'wet-steps-drip-line' }, attainment: 'know:wet-steps-drip-line' },
  { id: 'wayfarer-cavern-cycle', name: 'Gate of the Garden', look: 'memory', fills: { knows: 'wayfarer-cavern-cycle' }, attainment: 'know:wayfarer-cavern-cycle' },
  { id: 'wayfarer-cavern-meaning', name: 'Gate of Returning Water', look: 'memory', fills: { knows: 'wayfarer-cavern-meaning' }, attainment: 'know:wayfarer-cavern-meaning' },
  { id: 'highland-cavern-cycle', name: 'The Stair Lamps', look: 'memory', fills: { knows: 'highland-cavern-cycle' }, attainment: 'know:highland-cavern-cycle' },
  { id: 'highland-cavern-meaning', name: 'The Six Roads', look: 'memory', fills: { knows: 'highland-cavern-meaning' }, attainment: 'know:highland-cavern-meaning' },
  { id: 'hollow-grove-bark-marks', name: 'Bark Marks', look: 'memory', fills: { knows: 'hollow-grove-bark-marks' }, attainment: 'know:hollow-grove-bark-marks' },
]

const PLACE_SLOTS: readonly StorySlot[] = [
  { id: 'wet-steps', name: 'The Wet Steps', look: 'place', fills: { done: 'wet-steps' }, attainment: 'place:wet-steps' },
  { id: 'cistern', name: 'The Cistern', look: 'place', fills: { done: 'cistern' }, attainment: 'place:cistern' },
  { id: 'spring-heart', name: 'The Spring Heart', look: 'place', fills: { done: 'spring-heart' }, attainment: 'place:spring-heart' },
  { id: 'hall-of-hours', name: 'The Hall of Hours', look: 'place', fills: { done: 'hall-of-hours' }, attainment: 'place:hall-of-hours' },
  { id: 'six-roads', name: 'The Six Roads', look: 'place', fills: { done: 'six-roads' }, attainment: 'place:six-roads' },
  { id: 'accord-sanctum', name: 'The Accord Sanctum', look: 'place', fills: { done: 'accord-sanctum' }, attainment: 'place:accord-sanctum' },
  { id: 'chandler-house', name: 'Wenna’s House', look: 'place', fills: { done: 'chandler-house' }, attainment: 'place:chandler-house' },
  { id: 'chandler-cellar', name: 'Wenna’s Cellar', look: 'place', fills: { done: 'chandler-cellar' }, attainment: 'place:chandler-cellar' },
  { id: 'greenwood', name: 'The Greenwood', look: 'place', fills: { done: 'greenwood' }, attainment: 'place:greenwood' },
  { id: 'hollow-grove', name: 'The Hollow Grove', look: 'place', fills: { done: 'hollow-grove' }, attainment: 'place:hollow-grove' },
  { id: 'root-run', name: 'The Root Run', look: 'place', fills: { done: 'root-run' }, attainment: 'place:root-run' },
  { id: 'the-burrow', name: 'The Burrow', look: 'place', fills: { done: 'the-burrow' }, attainment: 'place:the-burrow' },
  { id: 'undercroft', name: 'The Undercroft', look: 'place', fills: { done: 'undercroft' }, attainment: 'place:undercroft' },
  { id: 'the-sump', name: 'The Sump', look: 'place', fills: { done: 'the-sump' }, attainment: 'place:the-sump' },
  { id: 'labyrinth', name: 'A labyrinth', look: 'place', fills: { done: 'labyrinth' }, attainment: 'place:labyrinth' },
  { id: 'grove-plot', name: 'Old Grove Plot', look: 'plot', fills: { done: 'island/found:grove-plot' }, attainment: 'plot:grove-plot' },
  { id: 'lakeside-plot', name: 'Lakeside Plot', look: 'plot', fills: { done: 'island/found:lakeside-plot' }, attainment: 'plot:lakeside-plot' },
  { id: 'cliff-plot', name: 'Cliffside Plot', look: 'plot', fills: { done: 'island/found:cliff-plot' }, attainment: 'plot:cliff-plot' },
  { id: 'tidewater-plot', name: 'Tidewater Plot', look: 'plot', fills: { done: 'island/found:tidewater-plot' }, attainment: 'plot:tidewater-plot' },
  { id: 'wet-steps-hall', name: 'Iron-bound door', look: 'place', fills: { done: 'wet-steps/door:hall-door' }, attainment: 'way:wet-steps-hall' },
  { id: 'cistern-shortcut', name: 'Cistern shutter', look: 'place', fills: { done: 'cistern/shutter:shortcut-shutter' }, attainment: 'way:cistern-shortcut' },
  { id: 'six-roads-east', name: 'The east door', look: 'place', fills: { done: 'six-roads/door:east-door' }, attainment: 'way:six-roads-east' },
  { id: 'sanctum-vault', name: 'The Sun Vault', look: 'place', fills: { done: 'accord-sanctum/shutter:sun-shutter' }, attainment: 'way:sanctum-vault' },
]

const TASK_SLOTS: readonly StorySlot[] = [
  { id: 'wet-steps-cycle', name: 'Gate of the Garden', look: 'task', fills: { done: 'wet-steps/gate:cycle' }, attainment: 'task:wet-steps-cycle' },
  { id: 'cistern-meaning', name: 'Gate of Returning Water', look: 'task', fills: { done: 'cistern/gate:meaning' }, attainment: 'task:cistern-meaning' },
  { id: 'hall-of-hours-cycle', name: 'The Hour Gate', look: 'task', fills: { done: 'hall-of-hours/gate:cycle' }, attainment: 'task:hall-of-hours-cycle' },
  { id: 'six-roads-meaning', name: 'The Center Gate', look: 'task', fills: { done: 'six-roads/gate:meaning' }, attainment: 'task:six-roads-meaning' },
]

const CONTRIBUTION_SLOTS: readonly StorySlot[] = [
  { id: 'mira', name: 'Mira', look: 'task', fills: { done: 'island/person:mira' }, attainment: 'contribution:mira' },
  { id: 'oren', name: 'Oren', look: 'task', fills: { done: 'island/person:oren' }, attainment: 'contribution:oren' },
  { id: 'sela', name: 'Sela', look: 'task', fills: { done: 'island/person:sela' }, attainment: 'contribution:sela' },
]

export const STORY_BOARDS: readonly StoryBoard[] = [
  { id: 'relics', title: 'Sigils', kind: 'relics', slots: RELIC_SLOTS },
  { id: 'items', title: 'Treasures', kind: 'items', slots: ITEM_SLOTS },
  { id: 'knowledge', title: 'Knowledge', kind: 'knowledge', slots: KNOWLEDGE_SLOTS },
  { id: 'places', title: 'Places', kind: 'places', slots: PLACE_SLOTS },
  { id: 'tasks', title: 'Tasks', kind: 'tasks', slots: TASK_SLOTS },
  { id: 'contributions', title: 'People', kind: 'contributions', slots: CONTRIBUTION_SLOTS },
]

/** One step of the way through the story. The guide shows the first step
 *  whose `when` holds and whose `done` does not, so steps finished early are
 *  skipped and the order below is the only thing that says what comes next. */
export interface GuideStep {
  readonly id: string
  /** What to do, in one line. */
  readonly text: string
  /** Where it happens on the island: an encounter or area id the pointer leads to. */
  readonly target?: string
  /** Offered once this holds; absent = from the start. */
  readonly when?: StoryWhen
  readonly done: StoryWhen
}

const PYRAMID_SOCKETS: StoryWhen = { all: Array.from({ length: 7 }, (_, index) => ({ done: `island/socket:pyramid-shrine:${index}` })) }
const TIDE_SOCKETS: StoryWhen = { all: Array.from({ length: 3 }, (_, index) => ({ done: `island/socket:tide-shrine:${index}` })) }
const PYRAMID_HEART: StoryWhen = { done: 'labyrinth/arrival:starbloom' }

export const STORY_GUIDE: readonly GuideStep[] = [
  { id: 'meet-mira', text: 'Talk to Mira on the valley’s west path. She has the first clue.', target: 'mira', done: { done: 'island/person:mira' } },
  { id: 'dawn-socket', text: 'Set the Dawn triangle into the Dawn Shrine, north of the valley.', target: 'dawn-shrine',
    when: { has: { kind: 'triangle', point: 0 } }, done: { done: 'island/socket:dawn-shrine:0' } },
  { id: 'sunseed', text: 'Walk into the Dawn Shrine. Sunseed’s rooms hide two more points and the heart hexagon.', target: 'dawn-shrine',
    when: { done: 'island/socket:dawn-shrine:0' },
    done: { all: [{ has: { kind: 'triangle', point: 1 } }, { has: { kind: 'triangle', point: 2 } }, { has: { kind: 'hexagon' } }] } },
  { id: 'tide-sockets', text: 'Bring the Tide and Root triangles and the heart hexagon to the Tide Observatory.', target: 'tide-shrine',
    when: { has: { kind: 'hexagon' } }, done: TIDE_SOCKETS },
  { id: 'tideglass', text: 'Walk into the Tide Observatory. Tideglass keeps the last three points.', target: 'tide-shrine',
    when: TIDE_SOCKETS, done: { has: { kind: 'star' } } },
  { id: 'pyramid-sockets', text: 'Your star is whole. Fill all seven sockets at the Pyramid of Accord.', target: 'pyramid-shrine',
    when: { has: { kind: 'star' } }, done: PYRAMID_SOCKETS },
  { id: 'starbloom', text: 'Walk into the Pyramid of Accord and reach its heart.', target: 'pyramid-shrine',
    when: PYRAMID_SOCKETS, done: PYRAMID_HEART },
  { id: 'wayfarer', text: 'Explore Wayfarer Cavern, three chambers deep, and bring back its spring crystal.', target: 'wayfarer-cavern',
    when: PYRAMID_HEART, done: { knows: 'wayfarer-spring' } },
  { id: 'highland', text: 'Climb down through Highland Cavern to the Accord Sanctum.', target: 'highland-cavern',
    when: PYRAMID_HEART, done: { knows: 'highland-accord' } },
  { id: 'wenna', text: 'Knock at Wenna’s door in Saltmere, south of the valley, and find her cellar.', target: 'chandler-door',
    when: PYRAMID_HEART, done: { done: 'chandler-cellar' } },
  { id: 'grove', text: 'Push your way into the dense grove in the heart of the valley. A whole wood waits inside.', target: 'valley-grove',
    when: PYRAMID_HEART, done: { done: 'greenwood' } },
  { id: 'hollow', text: 'Find the old hollow in the Greenwood, west of Still Pond.', target: 'old-hollow',
    when: { done: 'greenwood' }, done: { done: 'hollow-grove' } },
  { id: 'garden', text: 'Open the three coffers hidden in the Brick Garden with your wand.', target: 'hollis',
    when: PYRAMID_HEART, done: { all: [{ done: 'island/cache:court-cache' }, { done: 'island/cache:pond-cache' }, { done: 'island/cache:nook-cache' }] } },
  { id: 'plots', text: 'Every place is found. The empty plots are waiting for shrines other travellers will build.', done: { any: [] } },
]
