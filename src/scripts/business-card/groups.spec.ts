// scripts/business-card/groups.spec.ts

import { describe, expect, it } from 'vitest'
import {
  GROUP_NAME_MOST, MAX_GROUPS, changed, findPeople, groupMeant, groupMissed, groupNamed, groupSaid, groupsRead, groupsToMake, inGroup, opensOn, peopleSaid,
  turnGroup, turnPerson, withGroup, without, type CardGroup, type CardPerson,
} from './groups.js'

const PEOPLE: CardPerson[] = [
  { id: 'd1', name: 'Ada Moreno', company: 'Northwind', title: 'Product Designer', met: 'Tech meetup' },
  { id: 'd2', name: 'Ben Okafor', company: 'Okafor Electric', title: 'Electrician', met: 'Tech meetup' },
  { id: 'd3', name: 'Chloé Tan', company: 'Bread and Butter', title: 'Founder', met: 'Coffee bar' },
  { id: 'd4', name: 'Dev Patel', company: 'Northwind', title: 'Engineer', met: 'tech  meetup' },
  { id: 'c1', name: 'Adam Reed', company: '', title: '', met: '' },
]
const HELD = new Set(PEOPLE.map(one => one.id))
const GROUP: CardGroup = { id: 'g1', name: 'Tech meetup', of: ['d1', 'd2', 'd4'] }

describe('what is kept', () => {
  it('drops a bad group on its own and keeps the good ones', () => {
    expect(groupsRead(null)).toEqual([])
    expect(groupsRead({ g1: GROUP })).toEqual([])
    expect(groupsRead([null, 7, { id: 'x', name: 'A', of: [] }, { id: 'g2', name: '   ', of: ['d1'] }, GROUP, { ...GROUP, name: 'The same id' }])).toEqual([GROUP])
  })

  it('takes only ids for people, each once, and an open one only from among them', () => {
    expect(groupsRead([{ id: 'g3', name: ' A  long\nname ', of: ['d1', 'd1', 'site', '__proto__', 3, 'd2'], at: 'd9' }]))
      .toEqual([{ id: 'g3', name: 'A long name', of: ['d1', 'd2'] }])
    expect(groupsRead([{ ...GROUP, at: 'd2' }])[0]!.at).toBe('d2')
  })

  it('keeps no more than there is room for', () => {
    const many = Array.from({ length: MAX_GROUPS + 5 }, (_, at) => ({ id: `g${at + 1}`, name: `n${at}`, of: [] }))
    expect(groupsRead(many)).toHaveLength(MAX_GROUPS)
    expect(groupsRead([{ id: 'g1', name: 'x'.repeat(500), of: [] }])[0]!.name).toHaveLength(GROUP_NAME_MOST)
  })

  it('gives every new group an id of its own', () => {
    const { groups, made } = withGroup([{ ...GROUP, id: 'g7' }], 'Friends', ['d1', 'd1'])
    expect(made).toEqual({ id: 'g8', name: 'Friends', of: ['d1'] })
    expect(groups).toHaveLength(2)
  })

  it('forgets who was open when they leave the group', () => {
    const at = [{ ...GROUP, at: 'd2' }]
    expect(changed(at, 'g1', { of: ['d1'] })[0]).toEqual({ id: 'g1', name: 'Tech meetup', of: ['d1'] })
    expect(without(at, 'd2')[0]).toEqual({ id: 'g1', name: 'Tech meetup', of: ['d1', 'd4'] })
    expect(without(at, 'd1')[0]).toEqual({ id: 'g1', name: 'Tech meetup', of: ['d2', 'd4'], at: 'd2' })
  })
})

describe('turning', () => {
  it('opens on whoever was open last, else on the first who is still here', () => {
    expect(opensOn(GROUP, HELD)).toBe('d1')
    expect(opensOn({ ...GROUP, at: 'd4' }, HELD)).toBe('d4')
    expect(opensOn({ ...GROUP, at: 'd4' }, new Set(['d2']))).toBe('d2')
    expect(opensOn(GROUP, new Set())).toBeNull()
    expect(inGroup(GROUP, new Set(['d4', 'd1']))).toEqual(['d1', 'd4'])
  })

  it('goes round the people, both ways', () => {
    expect(turnPerson(GROUP, HELD, 'd1', 1)).toBe('d2')
    expect(turnPerson(GROUP, HELD, 'd4', 1)).toBe('d1')
    expect(turnPerson(GROUP, HELD, 'd1', -1)).toBe('d4')
    expect(turnPerson({ ...GROUP, of: ['d1'] }, HELD, 'd1', 1)).toBeNull()
  })

  it('goes round the groups, with everyone as one of the places and an empty group passed by', () => {
    const groups = [GROUP, { id: 'g2', name: 'Empty', of: ['d77'] }, { id: 'g3', name: 'Friends', of: ['d3'] }]
    expect(turnGroup(groups, HELD, null, 1)).toBe('g1')
    expect(turnGroup(groups, HELD, 'g1', 1)).toBe('g3')
    expect(turnGroup(groups, HELD, 'g3', 1)).toBeNull()
    expect(turnGroup(groups, HELD, null, -1)).toBe('g3')
    expect(turnGroup([], HELD, null, 1)).toBeUndefined()
    expect(turnGroup([groups[1]!], HELD, null, 1)).toBeUndefined()
  })
})

describe('who is meant', () => {
  const names = (text: string): string[] => findPeople(PEOPLE, text).map(one => one.name)

  it('finds by name, company, title and where they were met, a name first', () => {
    expect(names('ada')).toEqual(['Ada Moreno', 'Adam Reed'])
    expect(names('chloe')).toEqual(['Chloé Tan'])
    expect(names('northwind')).toEqual(['Ada Moreno', 'Dev Patel'])
    expect(names('Dev from Northwind')).toEqual(['Dev Patel'])
    expect(names('nobody')).toEqual([])
    expect(names('  ')).toEqual([])
  })

  it('reads several people out of a sentence, and says who was not found', () => {
    expect(peopleSaid(PEOPLE, 'Ben, Chloe and Zed')).toEqual({ ids: ['d2', 'd3'], missed: ['Zed'], several: [] })
    expect(peopleSaid(PEOPLE, 'everyone from Northwind').ids).toEqual(['d1', 'd4'])
    // A company with an "and" in it is not two people.
    expect(peopleSaid(PEOPLE, 'Bread and Butter')).toEqual({ ids: ['d3'], missed: [], several: [] })
  })

  it('takes a name for a whole one where something is done to who has it', () => {
    const all = [...PEOPLE, { id: 'd5', name: 'Al Reed', company: '', title: '', met: '' }, { id: 'd6', name: 'Valerie Fox', company: 'Royal Bank', title: '', met: '' }]
    expect(peopleSaid(all, 'Al').ids).toEqual(['d5'])
    expect(peopleSaid(all, 'Vale').ids).toEqual(['d6'])
    expect(peopleSaid(all, 'bank').ids).toEqual(['d6'])
    expect(peopleSaid(all, 'anker')).toEqual({ ids: [], missed: ['anker'], several: [] })
    // Two have it: nobody can tell which, and nobody is taken.
    expect(peopleSaid(all, 'Reed and Ben')).toEqual({ ids: ['d2'], missed: [], several: [{ said: 'Reed', ids: ['c1', 'd5'] }] })
    expect(peopleSaid(all, 'everyone from Northwind and Zed')).toEqual({ ids: ['d1', 'd4'], missed: ['Zed'], several: [] })
  })

  it('says back a group there is not', () => {
    expect(groupMissed('Ada in Lisbon to the group Friends')).toEqual({ people: 'Ada in Lisbon', group: 'Friends', out: false, sure: true })
    expect(groupMissed('Ben out of Friends')).toMatchObject({ people: 'Ben', group: 'Friends', out: true, sure: true })
    expect(groupMissed('Ada from Northwind')).toMatchObject({ sure: false })
    expect(groupMissed('Ada in a group')).toMatchObject({ people: 'Ada', group: '' })
    expect(groupMissed('Ada')).toBeNull()
  })

  it('reads people and the group they go to, or come out of', () => {
    const groups = [GROUP, { id: 'g2', name: 'Friends in Lisbon', of: [] }]
    expect(groupSaid(groups, 'Ada from Northwind to tech meetup')).toEqual({ people: 'Ada from Northwind', group: GROUP, out: false })
    expect(groupSaid(groups, 'Ben out of the group Tech Meetup')).toMatchObject({ people: 'Ben', out: true })
    expect(groupSaid(groups, 'Ben to Friends in Lisbon')).toMatchObject({ people: 'Ben', group: groups[1] })
    expect(groupSaid(groups, 'Ben from Accounts')).toBeNull()
  })

  it('knows a group however it is called', () => {
    const makers = { id: 'g3', name: 'Makers', of: [] }, crew = { id: 'g4', name: 'The Crew', of: [] }, theory = { id: 'g5', name: 'Group Theory', of: [] }
    for (const text of ['makers', 'the Makers group', 'the group Makers', 'to Makers', 'my group called Makers', 'the makers']) expect(groupMeant([crew, makers, theory], text), text).toBe(makers)
    expect(groupMeant([makers, crew], 'crew')).toBe(crew)
    expect(groupMeant([makers, theory], 'Group Theory')).toBe(theory)
    expect(groupMeant([makers], 'the group')).toBeNull()
    expect(groupMissed('Ada to the Friends group')).toMatchObject({ people: 'Ada', group: 'Friends' })
  })

  it('takes a comma before the last "and", everyone, and one\u2019s own card', () => {
    expect(peopleSaid(PEOPLE, 'Ada, Ben, and Dev')).toEqual({ ids: ['d1', 'd2', 'd4'], missed: [], several: [] })
    expect(peopleSaid(PEOPLE, 'everyone').ids).toHaveLength(PEOPLE.length)
    expect(peopleSaid(PEOPLE, 'me').ids).toEqual(['c1'])
    // Nobody is taken for "her", whatever a name or a place begins with.
    expect(peopleSaid([...PEOPLE, { id: 'd7', name: 'Herbert Lom', company: 'Themis', title: '', met: '' }], 'her and them')).toEqual({ ids: [], missed: ['her', 'them'], several: [] })
    expect(peopleSaid(PEOPLE, 'Ada\u2019s card').ids).toEqual(['d1'])
    expect(findPeople(PEOPLE, 'Ben\'s phone number').map(one => one.id)).toEqual(['d2'])
  })

  it('offers the groups that are there to be made', () => {
    expect(groupsToMake(PEOPLE, [])).toEqual([{ name: 'Tech meetup', of: ['d1', 'd2', 'd4'] }, { name: 'Northwind', of: ['d1', 'd4'] }])
    expect(groupsToMake(PEOPLE, [GROUP]).map(one => one.name)).toEqual(['Northwind'])
    expect(groupNamed([GROUP], '  TECH meetup! ')).toBe(GROUP)
    expect(groupNamed([GROUP], '')).toBeNull()
    const party = { id: 'g8', name: '\u{1f389}', of: [] }, rocket = { id: 'g9', name: '\u{1f680}', of: [] }
    expect(groupNamed([party, rocket], '\u{1f680}')).toBe(rocket)
    expect(groupNamed([party, rocket], '?')).toBeNull()
  })
})
