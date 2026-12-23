// games/bubble/parts/parts-format.spec.ts
//
// Every row has one canonical text: the header, then one setting a line in
// the kind's fixed order, LF between, no final newline. The kit's rowTexts
// writes each row that way. The strict readers take settings in any order
// and letter case, and refuse the whole row on any fault, naming each one.

import { describe, expect, it } from 'vitest'
import type { KeepsakeSetRow, LadderRow, SectionLayout } from '../engine/types.js'
import { encodeRoundText, decodeRoundText } from '../hive/round-tiles.js'
import { CAMPAIGN } from '../rounds/campaign.js'
import { MEADOW_ROUNDS } from '../rounds/meadow.js'
import { POND_ROUNDS } from '../rounds/pond.js'
import type { MazeDefinition, RoundDefinition } from '../rounds/round-format.js'
import { ROYAL_CHAMBER_ROUNDS } from '../rounds/royal-chamber.js'
import { packKit } from './pack-kit.js'
import {
  PART_TEXT_MOST, canonicalPartText, encodePlace, encodeSection, encodeTask, readItem, readKeepsakes, readLadder, readMaze, readOffer,
  readPartText, readPlace, readRound, readSection, readTask, readWorld, type BossRow, type ItemRow, type PartKind, type PartValue,
  type TaskRow,
} from './parts-format.js'
import { signText } from './parts-fixture.test.js'

const SECTION: SectionLayout = {
  id: 'garden', name: 'The  garden\nsection', slots: 20, fixed: [1, 5, 10, 15, 20], tall: [],
  easy: [4, 2, 3, 6, 7, 8, 9], hard: [11, 12, 13, 14, 16, 17, 18, 19], gate: 10, challenge: null,
  wander: 7, bonus: null, keepsakes: [3, 8, 13], tasks: [2],
}

describe('the canonical part text', () => {
  it('writes a section in its fixed order, lists as ranges, nothing as none, names on one line', () => {
    expect(encodeSection(SECTION)).toBe([
      'bubblebee:section 1',
      'id: garden',
      'name: The garden section',
      'slots: 20',
      'fixed: 1 5 10 15 20',
      'tall: none',
      'easy: 2-4 6-9',
      'hard: 11-14 16-19',
      'gate: 10',
      'challenge: none',
      'wander: 7',
      'bonus: none',
      'keepsakes: 3 8 13',
      'tasks: 2',
    ].join('\n'))
  })

  it('writes a place mark\'s where in words', () => {
    expect(encodePlace({ part: 'p', world: 'meadow', at: { kind: 'order', order: 3 } })).toBe('bubblebee:place 1\npart: p\nworld: meadow\nat: order 3')
    expect(encodePlace({ part: 'p', world: 'pond', at: { kind: 'keepsakes' } }).split('\n').at(-1)).toBe('at: keepsakes')
    expect(encodePlace({ part: 'p', world: 'pond', at: { kind: 'tier', tier: 'easy' } }).split('\n').at(-1)).toBe('at: tier easy')
  })

  it('leaves out a task\'s settings it does not have, and writes its reward', () => {
    const row = { id: 't1', word: 'pop', count: 5, seconds: null, pest: null, reward: { kind: 'points', look: 'honey', value: 500 }, world: 'meadow', tier: 'any' } as unknown as TaskRow
    expect(encodeTask(row)).toBe('bubblebee:task 1\nid: t1\nword: pop\ncount: 5\nreward: points honey 500\nworld: meadow\ntier: any')
  })

  it('is what canonicalPartText and the kit\'s rowTexts write, with no final newline', () => {
    expect(canonicalPartText('section', SECTION)).toBe(encodeSection(SECTION))
    const offers = [{ item: 'wings', price: 3, world: 'any' }, { item: 'shield', price: 5, world: 'pond' }]
    expect(packKit.rowTexts('offer', offers)).toEqual([
      'bubblebee:offer 1\nitem: wings\nprice: 3\nworld: any',
      'bubblebee:offer 1\nitem: shield\nprice: 5\nworld: pond',
    ])
    for (const text of packKit.rowTexts('offer', offers)) expect(text.endsWith('\n')).toBe(false)
  })
})

// ── the strict readers ──────────────────────────────────────────────────

const STANDARD: SectionLayout = {
  id: 'standard', name: 'A world of twenty rounds', slots: 20, fixed: [1, 5, 10, 15, 20], tall: [10, 20],
  easy: [2, 3, 4, 6, 7, 8, 9], hard: [11, 12, 13, 14, 16, 17, 18, 19], gate: 5, challenge: 15, wander: 10, bonus: 10,
  keepsakes: [3, 8, 13], tasks: [2, 4, 6, 7, 9, 11, 12, 14, 16, 17, 18, 19],
}
const ITEM: ItemRow = { id: 'clover', name: 'Clover', does: 'bubbles go farther', effect: 'clover', look: 'clover', weight: 3 }
const KEEPSAKES: KeepsakeSetRow = {
  id: 'meadow-keepsakes',
  keepsakes: [{ look: 'buttercup-locket', name: 'Buttercup locket' }, { look: 'grass-whistle', name: 'Grass whistle' }, { look: 'ladybird-button', name: 'Ladybird button' }],
}
const LADDER: LadderRow = {
  id: 'meadow-ladder',
  steps: [{ look: 'clover-bun', value: 300 }, { look: 'clover-bun', value: 400 }, { look: 'clover-bun', value: 500 }],
  large: { look: 'meadow-hamper', base: 5000, perClimb: 500 },
}
const MAZE: MazeDefinition = { id: 'meadow-maze', name: 'Clean Comb', world: 'meadow', map: ['@...........$'], clock: 20, dark: true }
const TASK: TaskRow = { id: 'meadow-task-1', word: 'trap', count: 2, seconds: 30, pest: 'ant', reward: { kind: 'item', item: 'clover' }, world: 'meadow', tier: 'easy' }
const BOSS: BossRow = { class: 'intermittent', health: 18, room: { ...ROYAL_CHAMBER_ROUNDS[4], id: 'honeycomb-boss', name: 'The Wax Gallery', world: 'honeycomb', bossKind: 'wax-moth' } }

/** One good row of every kind. */
const EVERY: { readonly [K in PartKind]: PartValue[K] } = {
  round: MEADOW_ROUNDS[0],
  place: { part: signText('a part'), world: 'meadow', at: { kind: 'slot', slot: 5 } },
  section: STANDARD,
  world: { id: 'meadow', name: 'The Meadow', look: 'meadow', section: 'standard' },
  item: ITEM,
  boss: BOSS,
  maze: MAZE,
  keepsakes: KEEPSAKES,
  offer: { item: 'wings', price: 7, world: 'any' },
  task: TASK,
  ladder: LADDER,
}

/** A row's text with one line changed. */
const swap = (text: string, from: string, to: string): string => {
  expect(text).toContain(from)
  return text.replace(from, to)
}

describe('the strict readers', () => {
  it('read every kind back to what was written, and the canonical text again', () => {
    for (const kind of Object.keys(EVERY) as PartKind[]) {
      const text = canonicalPartText(kind, EVERY[kind])
      const reading = readPartText(text)
      expect(reading.problems, kind).toEqual([])
      expect(reading.kind).toBe(kind)
      expect(reading.value, kind).toEqual(EVERY[kind])
      expect(canonicalPartText(kind, reading.value as PartValue[typeof kind])).toBe(text)
    }
  })

  it('take settings in any order and letter case, with blank lines, and write them back in order', () => {
    const text = ['bubblebee:world 1', '', 'SECTION: standard', 'Look: meadow', 'name:   The   Meadow  ', 'id: meadow', ''].join('\n')
    const reading = readWorld(text)
    expect(reading.problems).toEqual([])
    expect(canonicalPartText('world', reading.value!)).toBe(canonicalPartText('world', EVERY.world))
  })

  it('refuse text with no header: a hive tile\'s headerless text from a pack is never a row', () => {
    const tile = encodeRoundText(MEADOW_ROUNDS[0])
    const reading = readPartText(tile)
    expect(reading.value).toBeNull()
    expect(reading.kind).toBeNull()
    expect(reading.problems).toEqual(['part: the first line must be the header bubblebee:<kind> 1, like bubblebee:round 1'])
    expect(readPartText('').problems).toEqual(['part: the text is empty; a row starts with its header, like bubblebee:round 1'])
    expect(readPartText('bubblebee:planet 1\nid: x').problems).toEqual(['part: there is no kind of part called "planet"; the kinds are round, place, section, world, item, boss, maze, keepsakes, offer, task, ladder'])
    expect(readPartText('hivecomb:round 1\nid: x').value).toBeNull()
  })

  it('refuse a row made for a newer Bubblebee, and any version but 1', () => {
    const text = canonicalPartText('item', ITEM)
    expect(readPartText(swap(text, 'bubblebee:item 1', 'bubblebee:item 2')).problems).toEqual(['item: made for a newer Bubblebee (version 2)'])
    expect(readPartText(swap(text, 'bubblebee:item 1', 'bubblebee:item 0')).problems).toEqual(['item: the version must be 1'])
    expect(readPartText(swap(text, 'bubblebee:item 1', 'bubblebee:item one')).problems).toEqual(['item: the version must be 1'])
  })

  it('refuse a row over the size limit', () => {
    const row = 'bubblebee:offer 1\nitem: wings\nprice: 7\nworld: any'
    expect(readOffer(`${row}\n${' '.repeat(PART_TEXT_MOST - row.length - 1)}`).problems).toEqual([])
    const over = `${row}\n${' '.repeat(PART_TEXT_MOST - row.length)}`
    expect(readOffer(over).problems).toEqual([`part: the text is ${PART_TEXT_MOST + 1} bytes; a row holds at most ${PART_TEXT_MOST}`])
  })

  it('refuse the whole row on an unknown setting, a repeated one, a missing one or a stray line, naming each with the id', () => {
    const text = canonicalPartText('item', ITEM)
    const reading = readItem(`${text}\ncolour: green\nname: Again\nthis is not a setting`)
    expect(reading.value).toBeNull()
    expect(reading.problems).toEqual([
      'clover: line 8: there is no setting called "colour"; the settings are id, name, does, effect, look, weight',
      'clover: line 9: name is given twice',
      'clover: line 10: "this is not a setting" is not a setting; write a setting as name: value',
    ])
    expect(readItem(swap(text, '\nweight: 3', '')).problems).toEqual(['clover: there is no weight: line'])
    // A place and an offer have no id: their faults name the kind.
    expect(readOffer('bubblebee:offer 1\nitem: wings\nprice: 100\nworld: any').problems).toEqual(['offer: price must be a whole number from 1 to 99'])
  })

  it('check every place: a signature part, a world id and where it goes', () => {
    const text = canonicalPartText('place', EVERY.place)
    expect(readPlace(swap(text, 'at: slot 5', 'at: slot 41')).problems).toEqual(['place: at slot must be a whole number from 1 to 40'])
    expect(readPlace(swap(text, 'at: slot 5', 'at: tier medium')).problems).toEqual(['place: at tier must be one of easy, hard; it says "medium"'])
    expect(readPlace(swap(text, 'at: slot 5', 'at: order 100')).problems).toEqual(['place: at order must be a whole number from 1 to 99'])
    expect(readPlace(swap(text, 'at: slot 5', 'at: shelf')).problems[0]).toMatch(/^place: at must be slot/)
    expect(readPlace(swap(text, 'world: meadow', 'world: Meadow Land')).problems).toEqual(['place: world must be a lower-case word like meadow or night-garden, at most 32 characters'])
    expect(readPlace(swap(text, EVERY.place.part, 'abc')).problems).toEqual(['place: part must be a signature: 64 lower-case hex characters'])
    for (const at of ['bonus', 'gem', 'boss', 'maze', 'keepsakes', 'ladder', 'order 3', 'tier hard']) {
      expect(readPlace(swap(text, 'at: slot 5', `at: ${at}`)).problems, at).toEqual([])
    }
  })

  it('check a section: its slots partition, tall in fixed, detours in fixed, keepsakes and tasks drawn', () => {
    const text = canonicalPartText('section', STANDARD)
    expect(readSection(swap(text, 'slots: 20', 'slots: 4')).problems).toContain('standard: slots must be a whole number from 5 to 40')
    expect(readSection(swap(text, 'fixed: 1 5 10 15 20', 'fixed: 5 10 15 20')).problems).toEqual([
      'standard: fixed must hold slot 1 and slot 20',
      'standard: fixed, easy and hard together must name every slot from 1 to 20 once',
    ])
    expect(readSection(swap(text, 'tall: 10 20', 'tall: 9')).problems).toEqual(['standard: every tall slot must be a fixed slot'])
    expect(readSection(swap(text, 'gate: 5', 'gate: 6')).problems).toEqual(['standard: gate must be a fixed slot, or none'])
    expect(readSection(swap(text, 'keepsakes: 3 8 13', 'keepsakes: 3 8 10')).problems).toEqual(['standard: keepsakes must be drawn slots (easy or hard)'])
    expect(readSection(swap(text, 'keepsakes: 3 8 13', 'keepsakes: 3 3 8')).problems).toEqual(['standard: keepsakes must be 3 different slots, or none'])
    expect(readSection(swap(text, 'tasks: 2 4 6-7 9 11-12 14 16-19', 'tasks: 2-4')).problems).toEqual(['standard: tasks must be drawn slots that hold no keepsake'])
    expect(readSection(swap(text, 'easy: 2-4 6-9', 'easy: 2-4 6-9 4')).problems).toEqual(['standard: easy names a slot twice'])
    expect(readSection(swap(text, 'easy: 2-4 6-9', 'easy: 2 to 4')).problems).toEqual(['standard: easy must be whole numbers and ranges like 2-4 6-9, or none; it says "2 to 4"'])
  })

  it('check a world: a closed look, a section id and a name of 1 to 28', () => {
    const text = canonicalPartText('world', EVERY.world)
    expect(readWorld(swap(text, 'look: meadow', 'look: moon')).problems).toEqual(['meadow: look must be one of meadow, orchard, honeycomb, pond, greenhouse, night-garden, storm, royal-chamber; it says "moon"'])
    expect(readWorld(swap(text, 'name: The Meadow', `name: ${'x'.repeat(29)}`)).problems).toEqual(['meadow: name must be 1 to 28 characters'])
    // Order is a mark now, never a setting.
    expect(readWorld(`${text}\norder: 1`).problems).toEqual(['meadow: line 6: there is no setting called "order"; the settings are id, name, look, section'])
  })

  it('check an item: closed effects and looks, short words, a weight only for what the round\'s draw grows', () => {
    const text = canonicalPartText('item', ITEM)
    expect(readItem(swap(text, 'effect: clover', 'effect: laser')).problems[0]).toMatch(/^clover: effect must be one of /)
    expect(readItem(swap(text, 'weight: 3', 'weight: 10')).problems).toEqual(['clover: weight must be a whole number from 0 to 9'])
    expect(readItem(swap(text, 'name: Clover', `name: ${'x'.repeat(25)}`)).problems).toEqual(['clover: name must be 1 to 24 characters'])
    expect(readItem(swap(text, 'does: bubbles go farther', `does: ${'x'.repeat(61)}`)).problems).toEqual(['clover: does must be 1 to 60 characters'])
  })

  it('refuse a passive, the compass or the reed with weight 1, with the one weight message', () => {
    const rows: ItemRow[] = [
      { id: 'hushbell', name: 'Hushbell', does: 'Trapped pests sleep far longer', effect: 'hushbell', look: 'hushbell', weight: 1 },
      { id: 'waggle-compass', name: 'Waggle compass', does: 'Stinger bubbles you pop fire at pests up, down, left, right', effect: 'waggle-compass', look: 'waggle-compass', weight: 1 },
      { id: 'reed-pipe', name: 'Reed pipe', does: 'Lets your bubbles fly Medium or Long; switch as you play', effect: 'reed-pipe', look: 'reed-pipe', weight: 1 },
      { id: 'extra-bee', name: 'Extra bee', does: 'one more life', effect: 'extra-bee', look: 'extra-bee', weight: 1 },
    ]
    for (const row of rows) {
      expect(readItem(canonicalPartText('item', row)).problems).toEqual([
        `${row.id}: weight is 0 to 9, and above 0 only for a power-up the round's draw grows; ${row.effect} needs weight 0`,
      ])
      expect(readItem(canonicalPartText('item', { ...row, weight: 0 })).problems).toEqual([])
    }
  })

  it('check a task by its word: its count, seconds and pest, and its reward', () => {
    const text = canonicalPartText('task', TASK)
    expect(readTask(swap(text, 'count: 2', 'count: 5')).problems).toEqual(['meadow-task-1: count must be a whole number from 1 to 4'])
    expect(readTask(swap(text, 'seconds: 30', 'seconds: 61')).problems).toEqual(['meadow-task-1: seconds must be a whole number from 10 to 60'])
    expect(readTask(swap(text, '\npest: ant', '')).problems).toEqual(['meadow-task-1: a trap task needs a pest: line'])
    expect(readTask(swap(text, 'word: trap', 'word: unhurt')).problems).toEqual([
      'meadow-task-1: a unhurt task takes no count',
      'meadow-task-1: a unhurt task takes no seconds',
      'meadow-task-1: a unhurt task takes no pest',
    ])
    // Letters take one or two in up to two minutes (§1.28).
    const letters = canonicalPartText('task', { ...TASK, word: 'letters', count: 2, seconds: 120, pest: null })
    expect(readTask(letters).problems).toEqual([])
    expect(readTask(swap(letters, 'count: 2', 'count: 3')).problems).toEqual(['meadow-task-1: count must be a whole number from 1 to 2'])
    expect(readTask(swap(text, 'reward: item clover', 'reward: points clover-bun 905')).problems).toEqual(['meadow-task-1: reward points must be a multiple of 10'])
    expect(readTask(swap(text, 'reward: item clover', 'reward: points clover-bun 900')).problems).toEqual([])
    expect(readTask(swap(text, 'reward: item clover', 'reward: points sandwich 900')).problems).toEqual(['meadow-task-1: reward points must name a treat\'s look; there is none called "sandwich"'])
    expect(readTask(swap(text, 'tier: easy', 'tier: middling')).problems).toEqual(['meadow-task-1: tier must be one of easy, hard, any; it says "middling"'])
  })

  it('refuse a task whose reward names an item the plan deals: the compass and the reed, by membership', () => {
    const text = canonicalPartText('task', TASK)
    for (const item of ['waggle-compass', 'reed-pipe']) {
      expect(readTask(swap(text, 'reward: item clover', `reward: item ${item}`)).problems).toEqual([
        `meadow-task-1: ${item} is dealt by the plan, never a task reward`,
      ])
    }
  })

  it('check a ladder: 3 to 19 steps, each worth more, and the large item\'s numbers', () => {
    const text = canonicalPartText('ladder', LADDER)
    expect(readLadder(swap(text, 'step: clover-bun 500', 'step: clover-bun 400')).problems).toEqual(['meadow-ladder: each step must be worth more than the one before'])
    expect(readLadder(swap(text, '\nstep: clover-bun 500', '')).problems).toEqual(['meadow-ladder: a ladder has 3 to 19 steps; it gives 2'])
    expect(readLadder(swap(text, 'large: meadow-hamper 5000 500', 'large: meadow-hamper 999 500')).problems).toEqual(['meadow-ladder: the large base must be a whole number from 1000 to 50000'])
  })

  it('check a keepsake set: three different looks, each named', () => {
    const text = canonicalPartText('keepsakes', KEEPSAKES)
    expect(readKeepsakes(swap(text, 'keepsake: grass-whistle', 'keepsake: buttercup-locket')).problems).toEqual(['meadow-keepsakes: a set never holds one look twice'])
    expect(readKeepsakes(swap(text, 'keepsake: grass-whistle Grass whistle', 'keepsake: grass-whistle')).problems).toEqual(['meadow-keepsakes: line 4: a keepsake\'s name must be 1 to 24 characters, after its look'])
    expect(readKeepsakes(`${text}\nkeepsake: hive-bell Hive bell`).problems).toEqual(['meadow-keepsakes: a set holds exactly 3 keepsakes; it gives 4'])
  })

  it('read a maze by validateMaze, its rows as written', () => {
    const text = canonicalPartText('maze', MAZE)
    expect(readMaze(swap(text, 'clock: 20', 'clock: 91')).problems).toEqual(['meadow-maze: clock must be a whole number from 20 to 90'])
    expect(readMaze(swap(text, '@...........$', '@...........')).problems.length).toBeGreaterThan(0)
    const ragged: MazeDefinition = { ...MAZE, map: ['@...........', ' ...........', '  ..........$'] }
    expect(readMaze(canonicalPartText('maze', ragged)).value?.map).toEqual(ragged.map)
  })

  it('read a round only through decodeRoundText: `special: spark` is a stinger stream', () => {
    const pond = POND_ROUNDS.find(round => round.special === 'stinger') as RoundDefinition
    const text = swap(canonicalPartText('round', pond), 'special: stinger', 'special: spark')
    const reading = readRound(text)
    expect(reading.problems).toEqual([])
    expect(reading.value?.special).toBe('stinger')
    expect(canonicalPartText('round', reading.value!)).toBe(canonicalPartText('round', pond))
  })

  it('refuse a round row that is a boss or maze room, and a round that validateRound refuses', () => {
    expect(readRound(canonicalPartText('round', ROYAL_CHAMBER_ROUNDS[4])).problems).toEqual(['royal-chamber-5: a round row is a normal, bonus or gem round; a boss room is a boss row'])
    const broken = swap(canonicalPartText('round', MEADOW_ROUNDS[0]), 'world: meadow', 'world: mars')
    expect(readRound(broken).problems).toEqual(['meadow-1: unknown world mars'])
  })

  it('read a boss row: its boss, class and health, and its room as kind boss', () => {
    const text = canonicalPartText('boss', BOSS)
    expect(readPartText(swap(text, 'health: 18', 'health: 5')).problems).toEqual(['honeycomb-boss: health must be a whole number from 6 to 90'])
    expect(readPartText(swap(text, 'class: intermittent', 'class: minor')).problems).toEqual(['honeycomb-boss: class must be one of main, intermittent; it says "minor"'])
    expect(readPartText(swap(text, 'boss: wax-moth', 'boss: dragon')).problems[0]).toMatch(/^honeycomb-boss: boss must be one of wax-moth/)
    const noHealth = readPartText(swap(text, '\nhealth: 18', ''))
    expect(noHealth.problems).toEqual([])
    expect((noHealth.value as BossRow).health).toBeNull()
  })

  it('every wave 1 round reads as a round row, and what /bubble rounds writes still decodes as a tile', () => {
    for (const round of CAMPAIGN.filter(entry => entry.kind !== 'boss')) {
      expect(readRound(canonicalPartText('round', round)).problems, round.id).toEqual([])
      expect(decodeRoundText(encodeRoundText(round)).problems, round.id).toEqual([])
    }
  })
})
