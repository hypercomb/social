// games/solomon/parts/content-members.spec.ts
//
// A member text reads whole or is refused whole, with one code and the line
// it was found on; the writers give the one text a value has, and reading it
// back gives the same value.

import { describe, expect, it } from 'vitest'
import {
  FOE_LOOK_WORDS, ITEM_LOOK_WORDS, PERSISTED_FOE_IDS, PERSISTED_ITEM_IDS, memberMeaningOf, readMember, writeFoeMember,
  writeItemMember, writeTuneMember, writeWorldMember, type FoeMember, type ItemMember, type TowerWorldMember, type TuneMember,
} from './content-members.js'
import { REFUSALS } from './content-words.js'

const text = (...lines: string[]): string => lines.join('\n') + '\n'

const FOE = text(
  'solomon:foe 1', 'id moss-imp', 'name Moss imp', 'note A small green walker.', 'behaviour goblin', 'look bramble-imp',
  'speed 0.8', 'wake 1.5', 'end',
)
const ITEM = text(
  'solomon:item 1', 'id offer-ward', 'name Ward Stone', 'note Takes one hit, then cracks.', 'look ward-stone',
  'offer ward 1 5 -', 'charm ward-once clean 5', 'end',
)
const PLAIN_ITEM = text('solomon:item 1', 'id lamp-oil', 'name Lamp oil', 'note A little more light.', 'look wand', 'end')
const WORLD = text(
  'solomon:tower-world 1', 'id mossy-halls', 'name Mossy Halls', 'storey 2', 'look kiln', 'danger crumble', 'candle 9000',
  'tune -', "set moss-set Weaver's set", 'piece spindle masons-thimble Bone spindle', 'piece shuttle plumb-bob Oak shuttle',
  'piece bobbin hazel-fork Reed bobbin', 'unlock offer offer-chime', 'end',
)
const TUNE = text(
  'solomon:tune 1', 'id mossy-air', 'name Mossy air', 'for mossy-halls', '| {', '|   tempo: 90,', '|', '| }', 'end',
)

const refusal = (source: string) => {
  const reading = readMember(source)
  return reading.ok ? 'read' : `${reading.code}@${reading.line}`
}
const swap = (source: string, from: string, to: string): string => {
  expect(source.includes(from)).toBe(true)
  return source.replace(from, to)
}

describe('reading a member', () => {
  it('reads each family to its value', () => {
    expect(readMember(FOE)).toEqual({
      ok: true, meaning: 'solomon:foe',
      value: { id: 'moss-imp', name: 'Moss imp', note: 'A small green walker.', behaviour: 'goblin', look: 'bramble-imp', speed: 0.8, wake: 1.5 },
    })
    expect(readMember(ITEM)).toEqual({
      ok: true, meaning: 'solomon:item',
      value: {
        id: 'offer-ward', name: 'Ward Stone', note: 'Takes one hit, then cracks.', look: 'ward-stone',
        offer: { effect: 'ward', amount: 1, price: 5, unlockedBy: null },
        charm: { effect: 'ward-once', counter: 'clean', count: 5 },
      },
    })
    expect(readMember(PLAIN_ITEM)).toEqual({
      ok: true, meaning: 'solomon:item', value: { id: 'lamp-oil', name: 'Lamp oil', note: 'A little more light.', look: 'wand' },
    })
    expect(readMember(WORLD)).toEqual({
      ok: true, meaning: 'solomon:tower-world',
      value: {
        id: 'mossy-halls', name: 'Mossy Halls', storey: 2, look: 'kiln', danger: 'crumble', candle: 9000, tune: null,
        set: {
          id: 'moss-set', name: "Weaver's set",
          pieces: [
            { id: 'spindle', name: 'Bone spindle', look: 'masons-thimble' },
            { id: 'shuttle', name: 'Oak shuttle', look: 'plumb-bob' },
            { id: 'bobbin', name: 'Reed bobbin', look: 'hazel-fork' },
          ],
          unlock: { kind: 'offer', id: 'offer-chime' },
        },
      },
    })
    expect(readMember(TUNE)).toEqual({
      ok: true, meaning: 'solomon:tune',
      value: { id: 'mossy-air', name: 'Mossy air', for: 'mossy-halls', text: '{\n  tempo: 90,\n\n}' },
    })
  })

  it('names the meaning of a first line, whatever the family', () => {
    expect(memberMeaningOf(FOE)).toBe('solomon:foe')
    expect(memberMeaningOf('solomon:tower-room 1\nid a-room\n')).toBe('solomon:tower-room')
    expect(memberMeaningOf('a foe\n')).toBeNull()
  })

  it('takes the engine kind words as ids, and nothing else outside the id shape', () => {
    expect(refusal(swap(FOE, 'id moss-imp', 'id prowler'))).toBe('read')
    expect(refusal(swap(FOE, 'id moss-imp', 'id goblin'))).toBe('read')
    expect(refusal(swap(PLAIN_ITEM, 'id lamp-oil', 'id hourglassHalf'))).toBe('read')
    expect(refusal(swap(PLAIN_ITEM, 'look wand', 'look pageTime'))).toBe('read')
    expect(refusal(swap(PLAIN_ITEM, 'id lamp-oil', 'id hourGlass'))).toBe('bad-id@2')
    expect(refusal(swap(FOE, 'id moss-imp', 'id hourglassHalf'))).toBe('bad-id@2')
    expect(PERSISTED_FOE_IDS.has('goblin') && PERSISTED_FOE_IDS.has('flitter') && PERSISTED_FOE_IDS.has('guard')).toBe(true)
    expect(PERSISTED_ITEM_IDS.has('princess') && PERSISTED_ITEM_IDS.has('barrier')).toBe(true)
  })
})

describe('the look words', () => {
  it('are closed lists: every engine kind word draws as itself, and each family keeps to its own painter', () => {
    for (const kind of ['goblin', 'gargoil', 'dragon', 'saramandor', 'ghost', 'neul', 'sparkball', 'demonhead', 'panel']) {
      expect(FOE_LOOK_WORDS.has(kind), kind).toBe(true)
    }
    for (const kind of PERSISTED_ITEM_IDS) expect(ITEM_LOOK_WORDS.has(kind), kind).toBe(true)
    expect(ITEM_LOOK_WORDS.has('glint')).toBe(true)
    expect([...FOE_LOOK_WORDS].filter(word => ITEM_LOOK_WORDS.has(word))).toEqual([])
    expect(FOE_LOOK_WORDS.has('comet-moth') || ITEM_LOOK_WORDS.has('comet-moth')).toBe(false)
  })
})

describe('refusing a member whole', () => {
  const cases: readonly (readonly [string, string, string])[] = [
    // the first line
    ['a later version', swap(FOE, 'solomon:foe 1', 'solomon:foe 2'), 'wrong-key@1'],
    ['a room', swap(FOE, 'solomon:foe 1', 'solomon:tower-room 1'), 'wrong-key@1'],
    ['another scope', swap(FOE, 'solomon:foe 1', 'solomons-kingdom:foe 1'), 'wrong-key@1'],
    ['no meaning', swap(FOE, 'solomon:foe 1', 'a foe'), 'wrong-key@1'],
    ['over its limit', swap(FOE, 'note A small green walker.', `note ${'a'.repeat(3000)}`), 'too-large@1'],
    // the lines themselves
    ['carriage returns', FOE.replace(/\n/g, '\r\n'), 'bad-text@1'],
    ['a tab', swap(FOE, 'name Moss imp', 'name Moss\timp'), 'bad-text@3'],
    ['a trailing space', swap(FOE, 'name Moss imp', 'name Moss imp '), 'bad-text@3'],
    ['a leading space', swap(FOE, 'name Moss imp', ' name Moss imp'), 'bad-text@3'],
    ['no final line end', FOE.slice(0, -1), 'bad-text@9'],
    ['two final line ends', `${FOE}\n`, 'bad-text@10'],
    ['a blank line', swap(FOE, 'name Moss imp\n', 'name Moss imp\n\n'), 'bad-text@4'],
    // the fields
    ['an unknown field', swap(FOE, 'look bramble-imp\n', 'look bramble-imp\ncolour green\n'), 'unknown-field@7'],
    ['an unknown field after end', `${FOE}colour green\n`, 'bad-text@10'],
    ['a field twice', swap(FOE, 'name Moss imp\n', 'name Moss imp\nname Moss imp\n'), 'bad-text@4'],
    ['fields out of order', swap(FOE, 'name Moss imp\nnote A small green walker.', 'note A small green walker.\nname Moss imp'), 'bad-text@3'],
    ['a missing field', swap(FOE, 'wake 1.5\n', ''), 'bad-text@8'],
    ['no end', swap(FOE, 'end\n', ''), 'bad-text@8'],
    ['a field with no value', swap(FOE, 'name Moss imp', 'name'), 'bad-text@3'],
    ['a name too long', swap(FOE, 'name Moss imp', `name ${'m'.repeat(41)}`), 'bad-text@3'],
    ['a control character', swap(FOE, 'name Moss imp', 'name Moss\u0007imp'), 'bad-text@3'],
    ['two spaces in a name', swap(FOE, 'name Moss imp', 'name Moss  imp'), 'bad-text@3'],
    ['an offer of three words', swap(ITEM, 'offer ward 1 5 -', 'offer ward 1 5'), 'bad-text@6'],
    ['a tune with no score', swap(TUNE, '| {\n|   tempo: 90,\n|\n| }\n', ''), 'bad-text@5'],
    ['a score line with no space', swap(TUNE, '| }', '|}'), 'bad-text@8'],
    // ids
    ['an id with capitals', swap(FOE, 'id moss-imp', 'id Moss-imp'), 'bad-id@2'],
    ['an id too short', swap(FOE, 'id moss-imp', 'id m'), 'bad-id@2'],
    ['an id with a mark', swap(FOE, 'id moss-imp', 'id moss_imp'), 'bad-id@2'],
    ['an unlock naming no id', swap(WORLD, 'unlock offer offer-chime', 'unlock offer Offer'), 'bad-id@13'],
    // closed words
    ['a behaviour the game has not got', swap(FOE, 'behaviour goblin', 'behaviour comet'), 'bad-word@5'],
    ['a look that is not a word', swap(FOE, 'look bramble-imp', 'look Moss'), 'bad-word@6'],
    ['a foe look no painter draws', swap(FOE, 'look bramble-imp', 'look comet-moth'), 'bad-word@6'],
    ['an item look no painter draws', swap(PLAIN_ITEM, 'look wand', 'look comet-moth'), 'bad-word@5'],
    ['a foe wearing an item look', swap(FOE, 'look bramble-imp', 'look ward-stone'), 'bad-word@6'],
    ['an item wearing a foe look', swap(PLAIN_ITEM, 'look wand', 'look bramble-imp'), 'bad-word@5'],
    ['a keepsake piece look no painter draws', swap(WORLD, 'piece spindle masons-thimble', 'piece spindle spindle'), 'bad-word@10'],
    ['an old theme as a world look', swap(WORLD, 'look kiln', 'look sandstone'), 'bad-word@5'],
    ['a danger the game has not got', swap(WORLD, 'danger crumble', 'danger lava'), 'bad-word@6'],
    ['an offer effect the game has not got', swap(ITEM, 'offer ward', 'offer heal'), 'bad-word@6'],
    ['a counter the game has not got', swap(ITEM, 'ward-once clean', 'ward-once jump'), 'bad-word@7'],
    ['an unlock that is neither', swap(WORLD, 'unlock offer', 'unlock tune'), 'bad-word@13'],
    // numbers
    ['a speed written long', swap(FOE, 'speed 0.8', 'speed 0.80'), 'bad-number@7'],
    ['a speed of one written with a point', swap(FOE, 'speed 0.8', 'speed 1.0'), 'bad-number@7'],
    ['a speed too slow', swap(FOE, 'speed 0.8', 'speed 0.5'), 'bad-number@7'],
    ['a speed too fast', swap(FOE, 'speed 0.8', 'speed 1.7'), 'bad-number@7'],
    ['a wake too long', swap(FOE, 'wake 1.5', 'wake 3.1'), 'bad-number@8'],
    ['a storey above the top', swap(WORLD, 'storey 2', 'storey 6'), 'bad-number@4'],
    ['a storey with a leading zero', swap(WORLD, 'storey 2', 'storey 02'), 'bad-number@4'],
    ['a candle too short', swap(WORLD, 'candle 9000', 'candle 1999'), 'bad-number@7'],
    ['a price of nothing', swap(ITEM, 'ward 1 5 -', 'ward 1 0 -'), 'bad-number@6'],
    ['a charm count too high', swap(ITEM, 'clean 5', 'clean 51'), 'bad-number@7'],
  ]

  for (const [why, source, expected] of cases) {
    it(`refuses ${why}`, () => {
      expect(refusal(source)).toBe(expected)
    })
  }

  it('only ever answers a code from the one list', () => {
    for (const [, source] of cases) {
      const reading = readMember(source)
      expect(reading.ok).toBe(false)
      if (!reading.ok) expect(REFUSALS as readonly string[]).toContain(reading.code)
    }
  })
})

describe('writing a member', () => {
  it('writes each fixture back byte for byte', () => {
    const value = <T>(source: string): T => {
      const reading = readMember(source)
      if (!reading.ok) throw new Error(`${reading.code}@${reading.line}`)
      return reading.value as T
    }
    expect(writeFoeMember(value<FoeMember>(FOE))).toBe(FOE)
    expect(writeItemMember(value<ItemMember>(ITEM))).toBe(ITEM)
    expect(writeItemMember(value<ItemMember>(PLAIN_ITEM))).toBe(PLAIN_ITEM)
    expect(writeWorldMember(value<TowerWorldMember>(WORLD))).toBe(WORLD)
    expect(writeTuneMember(value<TuneMember>(TUNE))).toBe(TUNE)
  })

  it('reads back what it wrote, at the edges of every range', () => {
    for (const speed of [0.6, 0.7, 1, 1.1, 1.6]) {
      for (const wake of [0, 0.1, 2.9, 3]) {
        const foe: FoeMember = { id: 'edge-imp', name: 'Edge', note: 'At the edge.', behaviour: 'panel', look: 'panel', speed, wake }
        expect(readMember(writeFoeMember(foe))).toEqual({ ok: true, meaning: 'solomon:foe', value: foe })
      }
    }
    const item: ItemMember = {
      id: 'offer-key-finder', name: 'Key Whistle', note: 'Next world, the key glows.', look: 'key-whistle',
      offer: { effect: 'key-finder', amount: 9, price: 99, unlockedBy: 'gardeners' },
    }
    expect(readMember(writeItemMember(item))).toEqual({ ok: true, meaning: 'solomon:item', value: item })
    const tune: TuneMember = { id: 'a-tune', name: 'A tune', for: 'island', text: 'one\n\n  two' }
    expect(readMember(writeTuneMember(tune))).toEqual({ ok: true, meaning: 'solomon:tune', value: tune })
  })
})
