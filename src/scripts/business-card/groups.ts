// scripts/business-card/groups.ts
//
// GROUPS OF PEOPLE, WITH NO PAGE IN SIGHT (documentation/business-card.md,
// "Groups"). A group is a name and the people in it, by the ids their cards
// have on this device. It never holds a card, so a card that changes is
// changed in every group, and taking a group away takes nobody away.
//
// One group may be active, or none, and none is everyone. Which person of a
// group was open last is kept with the group (`at`): that is who it opens on.

import { foldWords, sameWords } from '../../hypercomb-essentials/src/interview/interview-options.js'

export interface CardGroup {
  readonly id: string
  readonly name: string
  readonly of: readonly string[]
  /** Who was open last. */
  readonly at?: string
}

/** Somebody who can be in a group, as the chat finds them. */
export interface CardPerson {
  readonly id: string
  readonly name: string
  readonly company: string
  readonly title: string
  /** Where they were met, in the person's own words. */
  readonly met: string
  /** The address their card is read from; none for a card that came in a link. */
  readonly address?: string
  /** It is the participant's own domain, kept among the others. */
  readonly me?: boolean
}

export const MAX_GROUPS = 64
export const GROUP_NAME_MOST = 40

const GROUP_ID = /^g([1-9]\d{0,8})$/
const PERSON_ID = /^[cd]\d{1,9}$/

/** A name as it is kept. */
export const groupName = (text: string): string => text.replace(/\s+/g, ' ').trim().slice(0, GROUP_NAME_MOST).trim()

/** What was kept, checked: each group on its own, and a bad one dropped. Who
 *  is no longer held stays out of what is shown, not out of what is kept
 *  (`inGroup`). */
export function groupsRead(kept: unknown): CardGroup[] {
  const out: CardGroup[] = [], ids = new Set<string>()
  for (const one of Array.isArray(kept) ? kept : []) {
    if (out.length >= MAX_GROUPS || !one || typeof one !== 'object') continue
    const { id, name, of, at } = one as Record<string, unknown>
    if (typeof id !== 'string' || !GROUP_ID.test(id) || ids.has(id)) continue
    const called = typeof name === 'string' ? groupName(name) : ''
    if (!called) continue
    const people = [...new Set((Array.isArray(of) ? of : []).filter((each): each is string => typeof each === 'string' && PERSON_ID.test(each)))]
    ids.add(id)
    out.push({ id, name: called, of: people, ...(typeof at === 'string' && people.includes(at) ? { at } : {}) })
  }
  return out
}

/** The group that has this very name, however it is typed. */
export const groupNamed = (groups: readonly CardGroup[], name: string): CardGroup | null =>
  name.trim() ? groups.find(one => sameWords(one.name, name)) ?? null : null

/** A group's own name, out of "the Makers group", "the group Makers" or "a new group called Makers". */
export const groupWords = (text: string): string => {
  const name = text.trim().replace(/^(?:(?:the|my|a new|a)\s+)?group\b\s*/i, '').replace(/^(?:called|named)\s+/i, '')
  return /^(?:(?:the|my|a new|a)\s+)?(.+?)\s+group$/i.exec(name)?.[1] ?? name
}

/** The group somebody means: one that has the name, else the one it is said about, with or without a "the". */
export function groupMeant(groups: readonly CardGroup[], text: string): CardGroup | null {
  const bare = (name: string): string => foldWords(name).replace(/^the /, ''), name = groupWords(text.replace(/^\s*to\s+/i, ''))
  return groupNamed(groups, text) ?? groupNamed(groups, name) ?? ((bare(name) && groups.find(one => bare(one.name) === bare(name))) || null)
}

/** Ids count up and are never random; one that was given out is not kept anywhere, so the next is past the highest there is. */
export function withGroup(groups: readonly CardGroup[], name: string, of: readonly string[]): { groups: CardGroup[]; made: CardGroup } {
  const last = groups.reduce((top, one) => Math.max(top, Number(GROUP_ID.exec(one.id)?.[1] ?? 0)), 0)
  const made: CardGroup = { id: `g${last + 1}`, name: groupName(name), of: [...new Set(of)] }
  return { groups: [...groups, made], made }
}

/** A group with something about it changed. */
export const changed = (groups: readonly CardGroup[], id: string, change: Partial<Omit<CardGroup, 'id'>>): CardGroup[] =>
  groups.map(one => {
    if (one.id !== id) return one
    const next = { ...one, ...change }
    return next.at && !next.of.includes(next.at) ? { id: next.id, name: next.name, of: next.of } : next
  })

/** The people of a group who are held here, in the group's order. */
export const inGroup = (group: CardGroup, held: ReadonlySet<string>): string[] => group.of.filter(id => held.has(id))

/** Who a group opens on: the last one open in it, else its first. */
export function opensOn(group: CardGroup, held: ReadonlySet<string>): string | null {
  const people = inGroup(group, held)
  return group.at && people.includes(group.at) ? group.at : people[0] ?? null
}

/** The person `by` places along from `from`, round and round. Alone, there is nobody to turn to. */
export function turnPerson(group: CardGroup, held: ReadonlySet<string>, from: string | null, by: 1 | -1): string | null {
  const people = inGroup(group, held)
  const at = from ? people.indexOf(from) : -1
  if (at < 0) return people[by > 0 ? 0 : people.length - 1] ?? null
  return people.length > 1 ? people[(at + by + people.length) % people.length]! : null
}

/** The group next to the active one, round and round: everyone (null), then
 *  each group that has somebody in it. `undefined`: there is nowhere to go. */
export function turnGroup(groups: readonly CardGroup[], held: ReadonlySet<string>, active: string | null, by: 1 | -1): string | null | undefined {
  const ring: (string | null)[] = [null, ...groups.filter(one => inGroup(one, held).length).map(one => one.id)]
  if (ring.length < 2) return undefined
  const at = Math.max(0, ring.indexOf(active))
  return ring[(at + by + ring.length) % ring.length]!
}

/** Words that say how somebody is meant, and not who. */
const BESIDE = new Set(['from', 'at', 'in', 'of', 'the', 'a', 'who', 'is', 'with'])

/** What of theirs is named with somebody: "Ada's card", "Ben's phone number". */
const THEIRS = /['\u2019]s?\s+(?:(?:business\s+)?card|(?:phone|mobile)(?:\s+number)?|number|e-?mail(?:\s+address)?)$/i

/** The words that say who. */
const whoWords = (text: string): string[] => {
  const said = foldWords(text.trim().replace(THEIRS, '')).split(' ').filter(Boolean), meant = said.filter(word => !BESIDE.has(word))
  return meant.length ? meant : said
}

/** Everyone a few words find: by name, company, title or where they were met. */
export function findPeople(people: readonly CardPerson[], text: string): CardPerson[] {
  const words = whoWords(text)
  if (!words.length) return []
  const rank = (one: CardPerson): number => {
    const name = foldWords(one.name), all = foldWords(`${one.name} ${one.company} ${one.title} ${one.met}`)
    // "designers" are found by what each of them is.
    if (!words.every(word => all.includes(word) || (word.length > 4 && word.endsWith('s') && all.includes(word.slice(0, -1))))) return 0
    // A name that starts with what was typed comes before one found by its company.
    return name.startsWith(words.join(' ')) ? 3 : words.every(word => name.includes(word)) ? 2 : 1
  }
  return people.map((one, at) => ({ one, at, is: rank(one) })).filter(each => each.is).sort((a, b) => b.is - a.is || a.at - b.at).map(each => each.one)
}

/** "Ada and Ben to Tech meetup", "Ben out of Tech meetup": the people, the
 *  group they are named with, and which way they go. A group's own name may
 *  have an "in" or a "to" in it, so what counts is whether a group is meant. */
export function groupSaid(groups: readonly CardGroup[], text: string): { people: string; group: CardGroup; out: boolean } | null {
  for (const at of text.matchAll(/\s+(out of|from|to|into|in)\s+/gi)) {
    const group = groupMeant(groups, text.slice(at.index + at[0].length))
    if (group && at.index) return { people: text.slice(0, at.index).trim(), group, out: /^(?:out of|from)$/i.test(at[1]!) }
  }
  return null
}

/** "Ada and Ben to Friends", where nothing here is called Friends: what was
 *  said, so that it can be said back and never taken for another group. */
export function groupMissed(text: string): { people: string; group: string; out: boolean; sure: boolean } | null {
  const at = /^(.+?)\s+(out of|into|to)\s+(.+)$/i.exec(text) ?? /^(.+?)\s+(from|in)\s+(.+)$/i.exec(text)
  if (!at) return null
  // "from" and "in" may as well say where somebody works.
  return { people: at[1]!, group: groupWords(at[3]!), out: /^(?:out of|from)$/i.test(at[2]!), sure: !/^(?:from|in)$/i.test(at[2]!) }
}

/** Everywhere without somebody whose card is gone. */
export const without = (groups: readonly CardGroup[], id: string): CardGroup[] =>
  groups.map(one => one.of.includes(id) ? { id: one.id, name: one.name, of: one.of.filter(each => each !== id), ...(one.at && one.at !== id ? { at: one.at } : {}) } : one)

export interface PeopleSaid {
  readonly ids: readonly string[]
  /** What found nobody, as it was said. */
  readonly missed: readonly string[]
  /** A name more than one person has: nobody can tell from it who is meant. */
  readonly several: readonly { readonly said: string; readonly ids: readonly string[] }[]
}

const BETWEEN = /\s*(?:[,;\n&]\s*(?:and\s+)?|\s(?:and|plus|with)\s)\s*/i

/** Everyone from somewhere. */
const EVERYONE = /^(?:everyone|everybody|all|people)\s+(?:from|at|in|of)\s+/i
/** Everyone there is. */
export const ALL_OF_THEM = /^(?:everyone|everybody|all of them)$/
const MYSELF = /^(?:me|myself|my card|my own card)$/
/** Somebody nobody here can know: whom the talk was about is not kept. */
const THAT_ONE = /^(?:him|her|them|it|us|this|that|they)$/

/** Who is meant where something is done to them, which asks for more than a
 *  search does: whole words of a name, else how its words begin, and only then
 *  where they work or were met. "Al" is Al, and neither Valerie nor the Royal Bank. */
function peopleMeant(people: readonly CardPerson[], text: string): { found: CardPerson[]; named: boolean } {
  const words = whoWords(text.replace(EVERYONE, '')), who = foldWords(text)
  if (!words.length || THAT_ONE.test(who)) return { found: [], named: false }
  if (ALL_OF_THEM.test(who)) return { found: [...people], named: false }
  if (MYSELF.test(who)) return { found: people.filter(one => one.me || one.id[0] === 'c'), named: true }
  const by = (of: (one: CardPerson) => string, fits: (word: string, said: string) => boolean): CardPerson[] =>
    people.filter(one => { const all = foldWords(of(one)).split(' '); return words.every(said => all.some(word => fits(word, said))) })
  const whole = (word: string, said: string): boolean => word === said, begins = (word: string, said: string): boolean => word.startsWith(said)
  if (!EVERYONE.test(text)) {
    for (const fits of [whole, begins]) { const found = by(one => one.name, fits); if (found.length) return { found, named: true } }
  }
  return { found: by(one => `${one.name} ${one.company} ${one.title} ${one.met}`, begins), named: false }
}

/** The people a sentence names: "Ada, Ben and Chloe", or a company everyone in it is found by. */
export function peopleSaid(people: readonly CardPerson[], text: string): PeopleSaid {
  const ids = new Set<string>(), missed: string[] = [], several: { said: string; ids: string[] }[] = []
  // Said whole first: a company may have an "and" in it.
  for (const part of peopleMeant(people, text).found.length ? [text] : text.split(BETWEEN)) {
    const said = part.trim()
    if (!foldWords(said)) continue
    const { found, named } = peopleMeant(people, said)
    if (!found.length) missed.push(said.replace(EVERYONE, ''))
    else if (named && found.length > 1) several.push({ said, ids: found.map(one => one.id) })
    else for (const one of found) ids.add(one.id)
  }
  return { ids: [...ids], missed, several }
}

/** Groups that are there to be made: two or more people met in the same place,
 *  or at the same company, that no group has yet. The biggest first. */
export function groupsToMake(people: readonly CardPerson[], groups: readonly CardGroup[], most = 4): { name: string; of: string[] }[] {
  const found = new Map<string, { name: string; of: string[] }>()
  for (const one of people) {
    for (const from of [one.met, one.company]) {
      const name = groupName(from), key = foldWords(name)
      if (!key) continue
      const at = found.get(key)
      if (!at) found.set(key, { name, of: [one.id] })
      else if (!at.of.includes(one.id)) at.of.push(one.id)
    }
  }
  return [...found.values()].filter(one => one.of.length > 1 && !groupNamed(groups, one.name)).sort((a, b) => b.of.length - a.of.length).slice(0, most)
}
