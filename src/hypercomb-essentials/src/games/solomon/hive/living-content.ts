// games/solomon/hive/living-content.ts
//
// The living world as a walk sees it: the members the game itself leaves in
// the four pools, joined by the ones on the participant's own lit tiles and
// the ones the hosts on the hive's shelf offer. `first` is what this hive
// holds; `full` waits for the hosts.
//
// Two rules keep a world the same for everyone who holds the same members:
//   - two members of one seat (the same person, the same secret, the same
//     step of the same place) are one seat: the game's own member keeps it,
//     then the participant's, then the lowest signature;
//   - the answer is ordered by what the members say, never by which host or
//     answer came first.
//
// Nothing is kept here. A member lives on the host that offers it.

import { SignatureService } from '@hypercomb/core'
import {
  contentZones, gatherContent, memoizedOfferedReadIo,
  type ContentAnswer, type ContentFamily, type ContentRefusal, type ContentStore,
} from '../../../pools/content-gather.js'
import { litNoteMembers } from '../../../pools/note-members.js'
import type { OfferedReadIo } from '../../../pools/offered-pool.js'
import { BUILT_IN_LIVING } from '../places/living-built-ins.js'
import {
  FIND_MEANING, LIVING_LIMITS, LIVING_MEANINGS, PERSON_MEANING, SECRET_MEANING, STAGE_MEANING,
  livingNoteMember, livingSeatOf, readLivingMember, writeLivingMember,
  type LivingMeaning, type LivingValue,
} from '../places/living-members.js'
import type { LivingContent, LivingFind, LivingPerson, LivingSecret, LivingStage } from '../places/living-world.js'

export interface LivingGathered {
  readonly content: LivingContent
  /** How many members were taken that the game did not leave itself. */
  readonly added: number
  readonly refused: readonly (ContentRefusal & { readonly meaning: string })[]
  readonly network: 'none' | 'partial' | 'done'
}

export interface LivingGatherOptions {
  /** The hosts to read; the hive's own shelf when left out. */
  readonly zones?: () => Promise<readonly string[]>
  /** How hosts are read; the live reads when left out. */
  readonly io?: OfferedReadIo
  /** The member texts on the participant's own lit tiles, by meaning; the hive's own when left out. */
  readonly own?: (meaning: LivingMeaning) => Promise<readonly string[]>
  /** The game's own members; the built-in ones when left out. */
  readonly shipped?: LivingContent
}

const encoder = new TextEncoder()
const exact = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
const textOf = (bytes: Uint8Array): string | null => {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch { return null }
}
const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** The members in the one order every hive tells them in. */
export function orderLiving(content: LivingContent): LivingContent {
  return {
    persons: [...content.persons].sort((a, b) => byText(a.who, b.who)),
    secrets: [...content.secrets].sort((a, b) => byText(a.world, b.world) || a.tier - b.tier || byText(a.id, b.id)),
    stages: [...content.stages].sort((a, b) => byText(a.world, b.world) || byText(a.place, b.place) || a.step - b.step || byText(a.id, b.id)),
    finds: [...content.finds].sort((a, b) => byText(a.world, b.world) || byText(a.cache, b.cache) || a.step - b.step || byText(a.id, b.id)),
  }
}

/** The game's own members as member texts, by meaning. */
export function livingTexts(content: LivingContent = BUILT_IN_LIVING): Record<LivingMeaning, string[]> {
  return {
    [PERSON_MEANING]: content.persons.map(person => writeLivingMember(PERSON_MEANING, person)),
    [SECRET_MEANING]: content.secrets.map(secret => writeLivingMember(SECRET_MEANING, secret)),
    [STAGE_MEANING]: content.stages.map(stage => writeLivingMember(STAGE_MEANING, stage)),
    [FIND_MEANING]: content.finds.map(find => writeLivingMember(FIND_MEANING, find)),
  }
}

const family = (meaning: LivingMeaning): ContentFamily<LivingValue> => ({
  meaning,
  maxBytes: LIVING_LIMITS[meaning],
  read: bytes => {
    const text = textOf(bytes)
    if (text === null) return { ok: false, code: 'bad-text' }
    const reading = readLivingMember(text)
    if (!reading.ok) return { ok: false, code: reading.code }
    if (reading.meaning !== meaning) return { ok: false, code: 'wrong-key' }
    return { ok: true, value: reading.value, closure: [] }
  },
  idOf: value => livingSeatOf(meaning, value),
})

/** The participant's own members, held in hand: a store that lists them by signature. */
async function ownStore(texts: Readonly<Record<LivingMeaning, readonly string[]>>): Promise<ContentStore> {
  const bytesBySig = new Map<string, Uint8Array>()
  const sigsByMeaning = new Map<string, string[]>()
  for (const meaning of LIVING_MEANINGS) {
    const sigs: string[] = []
    for (const text of texts[meaning]) {
      const bytes = encoder.encode(text)
      const sig = await SignatureService.sign(exact(bytes))
      bytesBySig.set(sig, bytes)
      sigs.push(sig)
    }
    sigsByMeaning.set(meaning, sigs)
  }
  return {
    openPool: async meaning => sigsByMeaning.get(meaning) ?? [],
    getResourceLocal: async sig => bytesBySig.get(sig) ?? null,
  }
}

const liveOwn = (meaning: LivingMeaning): Promise<readonly string[]> =>
  litNoteMembers({ meaning, draft: note => livingNoteMember(meaning, note) })

/** Gathers once: `first` from this hive alone, `full` once the hosts have answered. Never rejects. */
export function gatherLiving(options: LivingGatherOptions = {}): { readonly first: Promise<LivingGathered>; readonly full: Promise<LivingGathered> } {
  const shippedContent = options.shipped ?? BUILT_IN_LIVING
  const shipped = livingTexts(shippedContent)
  const shippedCount = LIVING_MEANINGS.reduce((sum, meaning) => sum + shipped[meaning].length, 0)
  const fallback: LivingGathered = { content: orderLiving(shippedContent), added: 0, refused: [], network: 'none' }
  const mine = (async () => {
    const own = options.own ?? liveOwn
    const texts = {} as Record<LivingMeaning, readonly string[]>
    for (const meaning of LIVING_MEANINGS) texts[meaning] = await own(meaning).catch(() => [] as readonly string[])
    return ownStore(texts)
  })()

  const admit = async (hosts: { readonly zones: readonly string[]; readonly io: OfferedReadIo } | null): Promise<LivingGathered> => {
    const store = await mine
    const answers = new Map<LivingMeaning, ContentAnswer<LivingValue>>()
    for (const meaning of LIVING_MEANINGS) {
      const run = gatherContent(family(meaning), {
        shipped: shipped[meaning].map(text => encoder.encode(text)),
        zones: hosts?.zones ?? [],
        off: new Set<string>(),
        store,
        ...(hosts ? { io: hosts.io } : {}),
      })
      answers.set(meaning, await (hosts ? run.full : run.first))
    }
    const valuesOf = <T extends LivingValue>(meaning: LivingMeaning): T[] => answers.get(meaning)!.members.map(member => member.value as T)
    const ordered = orderLiving({
      persons: valuesOf<LivingPerson>(PERSON_MEANING),
      secrets: valuesOf<LivingSecret>(SECRET_MEANING),
      stages: valuesOf<LivingStage>(STAGE_MEANING),
      finds: valuesOf<LivingFind>(FIND_MEANING),
    })
    // The game's own stages stand first: only so many things stand in a world
    // (PROPS_MAX), and what a host offers never takes the place of what ships.
    const own = new Set<LivingValue>(answers.get(STAGE_MEANING)!.members.filter(member => member.source === 'shipped').map(member => member.value))
    const content: LivingContent = { ...ordered, stages: [...ordered.stages.filter(stage => own.has(stage)), ...ordered.stages.filter(stage => !own.has(stage))] }
    const taken = content.persons.length + content.secrets.length + content.stages.length + content.finds.length
    const networks = [...answers.values()].map(answer => answer.network)
    return {
      content,
      added: Math.max(0, taken - shippedCount),
      refused: [...answers.entries()].flatMap(([meaning, answer]) => answer.refused.map(refusal => ({ ...refusal, meaning }))),
      network: networks.every(network => network === 'done') ? 'done' : networks.some(network => network !== 'none') ? 'partial' : 'none',
    }
  }

  const first = admit(null).catch(() => fallback)
  const full = first.then(async before => {
    const zones = await (options.zones ?? contentZones)().catch(() => [] as readonly string[])
    return admit({ zones, io: memoizedOfferedReadIo(options.io) }).catch(() => before)
  })
  return { first, full }
}
