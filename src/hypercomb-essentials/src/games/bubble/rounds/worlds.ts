// games/bubble/rounds/worlds.ts
//
// THE EIGHT WORLDS, in the order the campaign walks them. A world is a stretch
// of five rounds with one look, one cast of pests and one special bubble;
// what it looks like is the art's business (art/palette.ts), what it is
// called and which pests live there is here.

import type { EnemyKind, SpecialKind, WorldId } from './round-format.js'

export interface WorldDefinition {
  readonly id: WorldId
  /** What the world is called on a round's banner. */
  readonly name: string
  /** The pests its rounds are built from, most common first. */
  readonly cast: readonly EnemyKind[]
  /** The special bubble its rounds most often name (each round names its own, or none). */
  readonly special: SpecialKind
}

export const WORLDS: readonly WorldDefinition[] = [
  { id: 'meadow', name: 'The Meadow', cast: ['ant', 'wasp'], special: 'pollen' },
  { id: 'orchard', name: 'The Orchard', cast: ['ant', 'hopper', 'beetle'], special: 'honey' },
  { id: 'honeycomb', name: 'The Honeycomb', cast: ['wasp', 'hornet', 'ant', 'giant-hornet'], special: 'honey' },
  { id: 'pond', name: 'The Pond', cast: ['hopper', 'moth', 'spider', 'giant-hornet'], special: 'stinger' },
  { id: 'greenhouse', name: 'The Greenhouse', cast: ['beetle', 'spider', 'hornet'], special: 'stinger' },
  { id: 'night-garden', name: 'The Night Garden', cast: ['moth', 'spider', 'wasp', 'hornet', 'giant-hornet'], special: 'pollen' },
  { id: 'storm', name: 'The Storm', cast: ['wasp', 'hornet', 'hopper', 'beetle', 'moth', 'giant-hornet'], special: 'stinger' },
  { id: 'royal-chamber', name: 'The Royal Chamber', cast: ['hornet', 'beetle', 'spider', 'moth', 'wasp', 'ant', 'hopper', 'giant-hornet'], special: 'honey' },
]

/** The world a round belongs to, by id. */
export function worldOf(id: WorldId): WorldDefinition {
  const world = WORLDS.find(candidate => candidate.id === id)
  if (!world) throw new Error(`Unknown world ${id}`)
  return world
}
