// The living world as a walk sees it: the game's own members, the ones on the
// participant's lit tiles, and the ones hosts offer, in one order; a member
// that does not read is left out; a seat is taken once.

import { describe, expect, it } from 'vitest'
import { BUILT_IN_LIVING } from '../places/living-built-ins.js'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  FIND_MEANING, PERSON_MEANING, SECRET_MEANING, STAGE_MEANING, draftLivingMember, livingMeaningOf, livingNoteMember, writeLivingMember,
  type LivingMeaning,
} from '../places/living-members.js'
import type { LivingSecret } from '../places/living-world.js'
import { gatherLiving, livingTexts, orderLiving } from './living-content.js'

const NO_HOSTS = async (): Promise<readonly string[]> => []
const none = async (): Promise<readonly string[]> => []

const mine: LivingSecret = {
  ...BUILT_IN_LIVING.secrets[0]!, id: 'my-own-secret', name: 'The Thing I Hid',
  hints: [{ by: BUILT_IN_LIVING.persons[0]!.who, text: 'Somebody new buried something by the old stone.', needs: [] }],
}

describe('the living world gathered', () => {
  it('answers the game\'s own members in one order when nothing else is offered', async () => {
    const run = gatherLiving({ zones: NO_HOSTS, own: none })
    const first = await run.first, full = await run.full
    expect(first.content).toEqual(orderLiving(BUILT_IN_LIVING))
    expect(full.content).toEqual(first.content)
    expect(first.added).toBe(0)
    expect(first.refused).toEqual([])
  })

  it('takes a member from the participant\'s own lit tiles, usable at once', async () => {
    const own = async (meaning: LivingMeaning): Promise<readonly string[]> =>
      meaning === SECRET_MEANING ? [writeLivingMember(SECRET_MEANING, mine)] : []
    const first = await gatherLiving({ zones: NO_HOSTS, own }).first
    expect(first.added).toBe(1)
    expect(first.content.secrets.map(secret => secret.id)).toContain('my-own-secret')
    expect(first.content.secrets.length).toBe(BUILT_IN_LIVING.secrets.length + 1)
  })

  it('keeps the game\'s own stages ahead of a contributed one, wherever its name sorts', async () => {
    // A place named to sort before every shipped one: its things must not stand first.
    const early = { ...BUILT_IN_LIVING.stages[0]!, id: 'aa-first', place: 'aa', step: 1 }
    const own = async (meaning: LivingMeaning): Promise<readonly string[]> =>
      meaning === STAGE_MEANING ? [writeLivingMember(STAGE_MEANING, early)] : []
    const { content } = await gatherLiving({ zones: NO_HOSTS, own }).first
    expect(content.stages.length).toBe(BUILT_IN_LIVING.stages.length + 1)
    expect(content.stages.at(-1)!.id).toBe('aa-first')
    expect(content.stages.slice(0, -1)).toEqual(orderLiving(BUILT_IN_LIVING).stages)
  })

  it('takes every example the documentation gives, beside the game\'s own members', async () => {
    const page = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../documentation/solomon-living-world.md'), 'utf8')
    const notes = [...page.replace(/\r\n/g, '\n').matchAll(/```\n(solomon:world-[a-z]+ 1\n[\s\S]*?)```/g)].map(match => match[1]!)
    expect(notes.map(note => livingMeaningOf(note))).toEqual([PERSON_MEANING, SECRET_MEANING, STAGE_MEANING, FIND_MEANING])
    const own = async (meaning: LivingMeaning): Promise<readonly string[]> =>
      notes.flatMap(note => { const member = livingNoteMember(meaning, note); return member ? [member] : [] })
    const first = await gatherLiving({ zones: NO_HOSTS, own }).first
    expect(first.refused).toEqual([])
    expect(first.added).toBe(4)
    // The crossing stop shown on its own reads as a stop of the example person.
    const stop = JSON.parse(/```\n(\{ "hour"[^\n]*)\n```/.exec(page.replace(/\r\n/g, '\n'))![1]!)
    const person = JSON.parse(notes[0]!.slice(notes[0]!.indexOf('\n') + 1))
    expect(draftLivingMember(`${PERSON_MEANING} 1\n${JSON.stringify({ ...person, stops: [...person.stops, stop] })}`).ok).toBe(true)
  })

  it('leaves out a member that does not read, and never gives a seat away twice', async () => {
    const taken = { ...BUILT_IN_LIVING.persons[0]!, name: 'An Impostor' }
    const own = async (meaning: LivingMeaning): Promise<readonly string[]> =>
      meaning === PERSON_MEANING ? [writeLivingMember(PERSON_MEANING, taken), `${PERSON_MEANING} 1\n{"who":"nowhere"}\n`] : []
    const first = await gatherLiving({ zones: NO_HOSTS, own }).first
    expect(first.content.persons.length).toBe(BUILT_IN_LIVING.persons.length)
    expect(first.content.persons.find(person => person.who === taken.who)?.name).toBe(BUILT_IN_LIVING.persons[0]!.name)
    expect(first.refused.length).toBeGreaterThanOrEqual(1)
  })

  it('writes the game\'s members as the texts a pool holds', () => {
    const texts = livingTexts()
    expect(texts[SECRET_MEANING].length).toBe(BUILT_IN_LIVING.secrets.length)
    expect(texts[SECRET_MEANING][0]!.startsWith(`${SECRET_MEANING} 1\n`)).toBe(true)
  })
})
