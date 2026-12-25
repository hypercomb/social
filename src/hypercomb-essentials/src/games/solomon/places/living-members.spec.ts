// The living world's member texts: one member, one text, one signature; a
// text that is not exactly that is refused whole; a member written by hand
// is taken in any layout and answered as the text to leave in the pool.

import { describe, expect, it } from 'vitest'
import { BUILT_IN_LIVING } from './living-built-ins.js'
import {
  FIND_MEANING, LIVING_LIMITS, PERSON_MEANING, SECRET_MEANING, STAGE_MEANING,
  draftLivingMember, livingMeaningOf, livingNoteMember, livingSeatOf, readLivingMember, writeLivingMember,
} from './living-members.js'

const SECRET = BUILT_IN_LIVING.secrets[0]!
const text = writeLivingMember(SECRET_MEANING, SECRET)

describe('living world members', () => {
  it('writes every member the game leaves, and reads each back the same', () => {
    const all = [
      ...BUILT_IN_LIVING.persons.map(value => [PERSON_MEANING, value] as const),
      ...BUILT_IN_LIVING.secrets.map(value => [SECRET_MEANING, value] as const),
      ...BUILT_IN_LIVING.stages.map(value => [STAGE_MEANING, value] as const),
      ...BUILT_IN_LIVING.finds.map(value => [FIND_MEANING, value] as const),
    ]
    expect(all.length).toBeGreaterThan(40)
    for (const [meaning, value] of all) {
      const written = writeLivingMember(meaning, value)
      expect(new TextEncoder().encode(written).length, written.slice(0, 60)).toBeLessThanOrEqual(LIVING_LIMITS[meaning])
      const reading = readLivingMember(written)
      expect(reading.ok, written.slice(0, 80)).toBe(true)
      if (!reading.ok) continue
      expect(reading.meaning).toBe(meaning)
      expect(reading.value).toEqual(value)
      expect(writeLivingMember(meaning, reading.value)).toBe(written)
    }
  })

  it('names a member by its first line', () => {
    expect(livingMeaningOf(text)).toBe(SECRET_MEANING)
    expect(livingMeaningOf('solomon:foe 1\n{}\n')).toBeNull()
    expect(readLivingMember('solomon:foe 1\n{}\n')).toEqual({ ok: false, code: 'wrong-key' })
  })

  it('refuses a text that is not the canonical one, whole', () => {
    const body = JSON.parse(text.slice(text.indexOf('\n') + 1)) as Record<string, unknown>
    const again = (value: unknown, pretty = false): string => `${SECRET_MEANING} 1\n${pretty ? JSON.stringify(value, null, 2) : JSON.stringify(value)}\n`
    expect(readLivingMember(again(body))).toMatchObject({ ok: true })
    expect(readLivingMember(again(body, true))).toEqual({ ok: false, code: 'bad-text' })
    expect(readLivingMember(text + '\n')).toMatchObject({ ok: false })
    expect(readLivingMember(`${SECRET_MEANING} 1\n{not json\n`)).toEqual({ ok: false, code: 'not-json' })
    expect(readLivingMember(again({ ...body, extra: 1 }))).toEqual({ ok: false, code: 'unknown-field' })
    expect(readLivingMember(again({ ...body, id: 'Not An Id' }))).toMatchObject({ ok: false, code: 'bad-id' })
    expect(readLivingMember(again({ ...body, verb: 'teleport' }))).toMatchObject({ ok: false, code: 'bad-word' })
    expect(readLivingMember(again({ ...body, tier: 9 }))).toMatchObject({ ok: false })
    expect(readLivingMember(again({ ...body, name: 'x'.repeat(8000) }))).toMatchObject({ ok: false })
  })

  it('refuses a needs list that asks the same thing twice', () => {
    const stage = BUILT_IN_LIVING.stages[0]!
    const leave = (needs: unknown): string => `${STAGE_MEANING} 1\n${JSON.stringify({ ...stage, needs })}\n`
    const asked = { stage: 'island/aa', min: 1 }
    expect(readLivingMember(leave([asked, { ...asked, min: 2 }]))).toMatchObject({ ok: true })
    expect(readLivingMember(leave([asked, { days: 1 }, asked]))).toEqual({ ok: false, code: 'bad-text' })
    // Written in another order it is still the same need.
    expect(draftLivingMember(leave([asked, { min: 1, stage: 'island/aa' }]))).toEqual({ ok: false, code: 'bad-text' })
  })

  it('takes a member written by hand in any layout and answers the text to leave', () => {
    const body = JSON.parse(text.slice(text.indexOf('\n') + 1)) as unknown
    const byHand = `  ${SECRET_MEANING} 1\r\n${JSON.stringify(body, null, 2).replace(/\n/g, '\r\n')}\r\n\r\n`
    const drafted = draftLivingMember(byHand.trimStart())
    expect(drafted).toMatchObject({ ok: true, text })
    expect(livingNoteMember(SECRET_MEANING, byHand.trimStart())).toBe(text)
    // A note of another family, or one that is no member at all, is not this family's.
    expect(livingNoteMember(PERSON_MEANING, byHand.trimStart())).toBeNull()
    expect(livingNoteMember(SECRET_MEANING, 'Buy bread. Call the boatwright.')).toBeNull()
  })

  it('gives two members of one seat the same seat', () => {
    const stage = BUILT_IN_LIVING.stages[0]!
    expect(livingSeatOf(STAGE_MEANING, { ...stage, id: 'another-name' })).toBe(livingSeatOf(STAGE_MEANING, stage))
    const person = BUILT_IN_LIVING.persons[0]!
    expect(livingSeatOf(PERSON_MEANING, person)).toBe(person.who)
    expect(livingSeatOf(SECRET_MEANING, SECRET)).toBe(SECRET.id)
  })
})
