// revolucionstyle.com/decor/settings/kept/kept-setting.spec.ts
//
// A ROOM AS YOU LAID IT, AS A RECORD (W3-01): one spelling, one signature;
// strict to read; every thing in one place and every place holding one
// thing; taken from a stage as it stands; and said on a tile in two text
// fields the layout reads back to the same arrangement, never longer than
// the tile lets those fields run.

import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { SETTING_SCHEMA } from '../pick/setting-word.js'
import {
  KEPT_IN_FIELD, KEPT_OUT_FIELD, KEPT_SETTING_KEY, KEPT_SETTING_LIMITS, KEPT_SETTING_MEANING, KEPT_TILE_LIMITS,
  keptFields, keptFromRoom, keptOutOf, keptOutText, keptSeatsOf, keptSeatsText, keptSettingBytes, keptSettingDocument,
  makeKeptSetting, parseKeptSetting, sameKeptArrangement, type KeptSettingDocument,
} from './kept-setting.js'

const enc = new TextEncoder()
const sha = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')
const PICTURE = 'a'.repeat(64)

const desk = (more: Partial<Parameters<typeof keptSettingDocument>[0]> = {}): KeptSettingDocument => keptSettingDocument({
  room: 'daylight-desk',
  arrangement: 'composed',
  out: ['wrapper'],
  seats: [{ guest: 'burn', holder: 'box', seat: 'place-2' }, { guest: 'cutter', holder: 'drawer', seat: 'place-1' }],
  ...more,
})

describe('a kept room, as a record', () => {
  it('is a member of journal:setting, self-declared, in one spelling', () => {
    expect(KEPT_SETTING_MEANING).toBe('journal:setting')
    expect(new TextDecoder().decode(keptSettingBytes(desk()))).toBe(
      `{"${KEPT_SETTING_KEY}":1,"room":"daylight-desk","arrangement":"composed","out":["wrapper"],"in":[["burn","box","place-2"],["cutter","drawer","place-1"]]}`,
    )
    const named = keptSettingBytes(desk({ name: 'Sunday desk', picture: PICTURE }))
    expect(new TextDecoder().decode(named)).toMatch(/,"name":"Sunday desk","picture":"a{64}"}$/)
  })

  it('says the same arrangement the same way, however it was given', () => {
    const a = desk({
      out: ['wrapper', 'stamp', 'wrapper', 'not a word'],
      seats: [{ guest: 'cutter', holder: 'drawer', seat: 'place-1' }, { guest: 'burn', holder: 'box', seat: 'place-2' }],
    })
    const b = desk({ out: ['stamp', 'wrapper'] })
    expect(a.out).toEqual(['stamp', 'wrapper'])
    expect(sha(keptSettingBytes(a))).toBe(sha(keptSettingBytes(b)))
  })

  it('puts each thing in one place, each place holds one thing, and nothing set out sits anywhere', () => {
    const doc = keptSettingDocument({
      room: 'daylight-desk',
      out: ['wrapper'],
      seats: [
        { guest: 'wrapper', holder: 'box', seat: 'place-1' },
        { guest: 'burn', holder: 'box', seat: 'place-2' },
        { guest: 'burn', holder: 'drawer', seat: 'place-1' },
        { guest: 'gold', holder: 'box', seat: 'place-2' },
        { guest: 'box', holder: 'box', seat: 'place-3' },
      ],
    })
    expect(doc.seats).toEqual([{ guest: 'burn', holder: 'box', seat: 'place-2' }])
    expect(doc.arrangement).toBe('')
  })

  it('reads back what it wrote, under the signature of its bytes', async () => {
    const made = await makeKeptSetting(desk({ name: 'Sunday desk', picture: PICTURE }))
    expect(made).not.toBeNull()
    expect(made!.setting.sig).toBe(sha(made!.bytes))
    const read = await parseKeptSetting(made!.bytes, made!.setting.sig)
    expect(read).toEqual({ ok: true, setting: made!.setting })
    expect((await parseKeptSetting(made!.bytes, 'b'.repeat(64)))).toEqual({ ok: false, refusal: 'signature' })
  })

  it('refuses, and never mends, what the format does not say', async () => {
    const refusal = async (text: string): Promise<string | undefined> => {
      const read = await parseKeptSetting(enc.encode(text))
      return read.ok ? undefined : read.refusal
    }
    const good = new TextDecoder().decode(keptSettingBytes(desk()))
    expect(await refusal('not json')).toBe('json')
    expect(await refusal('[1]')).toBe('json')
    expect(await refusal(good.replace(':1,', ':2,'))).toBe('version')
    expect(await refusal(good.replace('"room"', '"rooms"'))).toBe('unknownField')
    expect(await refusal(good.replace('daylight-desk', 'a room'))).toBe('room')
    expect(await refusal(good.replace('"composed"', '"com posed"'))).toBe('arrangement')
    expect(await refusal(good.replace('["wrapper"]', '"wrapper"'))).toBe('out')
    expect(await refusal(good.replace('["cutter","drawer","place-1"]', '["cutter","drawer"]'))).toBe('in')
    expect(await refusal(good.replace(/}$/, ',"name":"  padded "}'))).toBe('name')
    expect(await refusal(good.replace(/}$/, ',"picture":"not a signature"}'))).toBe('picture')
    // Another spelling of the same room is another signature: refused.
    expect(await refusal(good.replace('"out":["wrapper"]', '"out": ["wrapper"]'))).toBe('spelling')
    expect(await refusal(good.replace('[["burn","box","place-2"],["cutter","drawer","place-1"]]', '[["cutter","drawer","place-1"],["burn","box","place-2"]]'))).toBe('spelling')
    expect((await parseKeptSetting(new Uint8Array(KEPT_SETTING_LIMITS.bytes + 1))).ok).toBe(false)
    const crowded = keptSettingDocument({ room: 'daylight-desk', out: Array.from({ length: KEPT_SETTING_LIMITS.things + 1 }, (_, i) => `thing-${i}`) })
    expect(await makeKeptSetting(crowded)).toBeNull()
  })

  it('takes the tile\'s limits from the tile\'s own schema, never a second copy', () => {
    const schema = SETTING_SCHEMA as Readonly<Record<string, { readonly max?: number } | undefined>>
    for (const field of ['arrangement', KEPT_OUT_FIELD, KEPT_IN_FIELD] as const) {
      expect(KEPT_TILE_LIMITS[field], field).toBe(schema[field]?.max ?? Number.POSITIVE_INFINITY)
    }
  })

  it('refuses a record the tile could only lay in part: one character past a field\'s limit, never at it', async () => {
    /** Words that, said apart by spaces, run to exactly `length` characters:
     *  words of 30 while far from it, the last one stretched to land on it. */
    const wordsOf = (length: number, stem: string): string[] => {
      const words: string[] = []
      const left = (): number => length - keptOutText(words).length - (words.length ? 1 : 0)
      while (left() > KEPT_SETTING_LIMITS.word) words.push(`${stem}${String(words.length).padStart(2, '0')}-`.padEnd(30, 'x'))
      words.push(`${stem}${String(words.length).padStart(2, '0')}-`.padEnd(left(), 'x'))
      return words
    }
    const refused = async (doc: KeptSettingDocument): Promise<string | undefined> => {
      const read = await parseKeptSetting(keptSettingBytes(doc))
      return read.ok ? undefined : read.refusal
    }
    const finite = (field: keyof typeof KEPT_TILE_LIMITS): number | null =>
      Number.isFinite(KEPT_TILE_LIMITS[field]) ? KEPT_TILE_LIMITS[field] : null
    const arrangement = finite('arrangement')
    if (arrangement !== null && arrangement < KEPT_SETTING_LIMITS.word) {
      expect(await refused(desk({ arrangement: 'a'.repeat(arrangement) }))).toBeUndefined()
      expect(await refused(desk({ arrangement: 'a'.repeat(arrangement + 1) }))).toBe('arrangement')
    }
    const out = finite(KEPT_OUT_FIELD)
    if (out !== null) {
      const at = wordsOf(out, 'o'), past = wordsOf(out + 1, 'o')
      expect(keptOutText(at)).toHaveLength(out)
      expect(keptOutText(past)).toHaveLength(out + 1)
      expect(await refused(desk({ out: at, seats: [] }))).toBeUndefined()
      expect(await refused(desk({ out: past, seats: [] }))).toBe('out')
      expect(await makeKeptSetting(desk({ out: past, seats: [] }))).toBeNull()
    }
    const within = finite(KEPT_IN_FIELD)
    if (within !== null) {
      // `thing:drawer:place-N` tokens, the last thing's word stretched to land exactly.
      const seatsOf = (length: number) => {
        const seats: { guest: string; holder: string; seat: string }[] = []
        const rest = (): number => `:drawer:place-${seats.length + 1}`.length
        const left = (): number => length - keptSeatsText(seats).length - (seats.length ? 1 : 0)
        const guest = (size: number): string => `thing-${String(seats.length).padStart(2, '0')}-`.padEnd(size, 'x')
        while (left() - rest() > KEPT_SETTING_LIMITS.word) seats.push({ guest: guest(30), holder: 'drawer', seat: `place-${seats.length + 1}` })
        seats.push({ guest: guest(left() - rest()), holder: 'drawer', seat: `place-${seats.length + 1}` })
        return seats
      }
      const at = seatsOf(within), past = seatsOf(within + 1)
      expect(keptSeatsText(at)).toHaveLength(within)
      expect(keptSeatsText(past)).toHaveLength(within + 1)
      expect(await refused(desk({ out: [], seats: at }))).toBeUndefined()
      expect(await refused(desk({ out: [], seats: past }))).toBe('in')
    }
  })

  it('is the same room whatever it is called or pictured as', () => {
    expect(sameKeptArrangement(desk(), desk({ name: 'Sunday desk', picture: PICTURE }))).toBe(true)
    expect(sameKeptArrangement(desk(), desk({ out: [] }))).toBe(false)
    expect(sameKeptArrangement(desk(), desk({ arrangement: 'set-out' }))).toBe(false)
    expect(sameKeptArrangement(desk(), desk({ room: 'evening-lounge' }))).toBe(false)
    expect(sameKeptArrangement(desk(), desk({ seats: [{ guest: 'burn', holder: 'box', seat: 'place-3' }, { guest: 'cutter', holder: 'drawer', seat: 'place-1' }] }))).toBe(false)
  })
})

describe('taken from the room as it stands', () => {
  it('keeps what a hand set out, and where every other thing sits', () => {
    const sits: Record<string, { host: string; seat: string }> = {
      burn: { host: 'box', seat: 'place-2' },
      cutter: { host: 'drawer', seat: 'place-1' },
      // A word the tile says is set out, but the stage still has seated, is out.
      wrapper: { host: 'box', seat: 'place-1' },
    }
    const doc = keptFromRoom({
      room: 'daylight-desk',
      arrangement: 'composed',
      out: ['wrapper'],
      names: ['header', 'scroll', 'wrapper', 'burn', 'cutter', 'box', 'drawer'],
      seatOf: name => sits[name] ?? null,
    })
    expect(doc).toEqual(desk())
  })

  it('keeps where the tile says a thing waits for whatever the stage seats nowhere (a narrow surface seats nothing); the stage says first', () => {
    const held = [
      { guest: 'burn', holder: 'drawer', seat: 'place-4' },
      { guest: 'cutter', holder: 'drawer', seat: 'place-1' },
      // Set out by a hand: it sits nowhere, whatever the tile once said.
      { guest: 'wrapper', holder: 'box', seat: 'place-1' },
    ]
    const narrow = keptFromRoom({ room: 'daylight-desk', arrangement: 'composed', out: ['wrapper'], names: ['burn', 'cutter', 'wrapper'], seatOf: () => null, held })
    expect(narrow.seats).toEqual([{ guest: 'burn', holder: 'drawer', seat: 'place-4' }, { guest: 'cutter', holder: 'drawer', seat: 'place-1' }])
    // The stage seats the burn seal in the box now: that is where it is.
    const wide = keptFromRoom({
      room: 'daylight-desk', arrangement: 'composed', out: ['wrapper'], names: ['burn', 'cutter', 'wrapper'], held,
      seatOf: name => (name === 'burn' ? { host: 'box', seat: 'place-2' } : null),
    })
    expect(wide).toEqual(desk())
  })
})

describe('said on a tile', () => {
  it('writes `out` and `in` as words apart by spaces, and reads them back', () => {
    const doc = desk()
    const fields = keptFields(doc)
    expect(fields).toEqual({ arrangement: 'composed', [KEPT_OUT_FIELD]: 'wrapper', [KEPT_IN_FIELD]: 'burn:box:place-2 cutter:drawer:place-1' })
    expect(keptOutOf(fields.out)).toEqual(['wrapper'])
    expect(keptSeatsOf(fields.in)).toEqual(doc.seats)
    expect(keptOutText(['b', 'a', 'a'])).toBe('a b')
    expect(keptSeatsText([{ guest: 'b', holder: 'box', seat: 'p' }, { guest: 'a', holder: 'box', seat: 'q' }])).toBe('a:box:q b:box:p')
  })

  it('leaves out what does not read', () => {
    expect(keptSeatsOf('a:box:p1 broken a:box:p2 b:c:d:e c::p d:tray:p3')).toEqual([
      { guest: 'a', holder: 'box', seat: 'p1' },
      { guest: 'd', holder: 'tray', seat: 'p3' },
    ])
    expect(keptSeatsOf(undefined)).toEqual([])
    expect(keptOutOf(' wrapper  burn not/a/word ')).toEqual(['burn', 'wrapper'])
  })
})
