// games/solomon/parts/content-words.ts
//
// The words the Tower's content is spoken in. Each family of content is a
// pool of meaning: a set of member texts, each named by its own signature,
// left on a participant's host and read as the union of the hosts a hive
// follows. The first line of a member names its meaning and version
// (`solomon:tower-room 1`). These meanings are seeded in core
// (pool-registry.ts and pool-kinds.ts); their spelling never changes.

/** A world of the Tower: its name, storey, look, danger, candle and keepsake set. */
export const TOWER_WORLD_MEANING = 'solomon:tower-world'
/** A room of the Tower (opener, showcase, pool, boss, landing or vault), with its route. */
export const TOWER_ROOM_MEANING = 'solomon:tower-room'
/** A foe: a name and a look over one of the game's own behaviours. */
export const FOE_MEANING = 'solomon:foe'
/** An item: a shop offer or a charm. */
export const ITEM_MEANING = 'solomon:item'
/** A tune, written as text. */
export const TUNE_MEANING = 'solomon:tune'

// The living world's families (places/living-members.ts): who walks a world,
// what it hides, how its places grow, and what its chests hold the next time.
/** A person of a world: a temper, something they are after, and a day they keep. */
export const PERSON_MEANING = 'solomon:world-person'
/** A secret of a world: where it lies, what it asks for, and who lets slip what about it. */
export const SECRET_MEANING = 'solomon:world-secret'
/** One stage of a place's growth: what it asks for, what it builds, what people say then. */
export const STAGE_MEANING = 'solomon:world-stage'
/** What a chest holds the next time it is opened, and when. */
export const FIND_MEANING = 'solomon:world-find'
export const LIVING_MEANINGS = [PERSON_MEANING, SECRET_MEANING, STAGE_MEANING, FIND_MEANING] as const
export type LivingMeaning = typeof LIVING_MEANINGS[number]

/** A member's id: a short lowercase word, open to anyone. */
export const MEMBER_ID = /^[a-z][a-z0-9-]{1,31}$/

/** Why a strict reader refused a member, one code a member. A refused member
 *  is never partly used. */
export const REFUSALS = [
  'too-large', 'not-json', 'wrong-key', 'unknown-field', 'bad-text', 'bad-id', 'bad-number', 'bad-word', 'bad-signature',
  'closure-missing', 'closure-refused', 'unknown-foe', 'unknown-item', 'unproven', 'id-taken', 'seat-taken',
] as const
export type Refusal = typeof REFUSALS[number]

const KILOBYTE = 1024
/** The most bytes a member text may have, by meaning. A room's limit counts its route. */
export const MEMBER_LIMITS: Readonly<Record<string, number>> = Object.freeze({
  [TOWER_ROOM_MEANING]: 16 * KILOBYTE,
  [TOWER_WORLD_MEANING]: 8 * KILOBYTE,
  [FOE_MEANING]: 2 * KILOBYTE,
  [ITEM_MEANING]: 2 * KILOBYTE,
  [TUNE_MEANING]: 2 * KILOBYTE,
})
