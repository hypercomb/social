// The closed sets of look words: what each painter can draw, named apart from
// the painters so a place can say how it looks without importing any art.

/** A treasure the island hands out, as the item painter draws it. */
export const TREASURE_KINDS = ['note', 'gem', 'coins', 'feather', 'key', 'great-key', 'map', 'lodestone', 'lantern'] as const
export type TreasureKind = typeof TREASURE_KINDS[number]

/** A thing on the island or in a cavern, as the place painter draws it. */
export type PlaceSprite = 'shrine' | 'pyramid' | 'cavern' | 'plot' | 'cache' | 'cache-open' | 'sign'
  // Inside the caverns.
  | 'tablet' | 'rune-door' | 'rune-door-open' | 'cave-exit' | 'crystal' | 'alcove'
  // An area place crossed by walking through it, not entered by a door.
  | 'grove'

/** How a way in is taken. */
export type EntranceWay =
  | 'push'   // walk into it and hold: doors, cave mouths, passes, holes, wells, the tower door, a seated thing
  | 'step'   // cross into it: an open labyrinth square
  | 'area'   // push any cell of a region: a grove, a trail into a wood
  | 'spot'   // choose it on a picture: click, tap, E or Enter

/** What a way in looks like where it sits. A painter exists for each. */
export type EntranceLook =
  | 'door' | 'cave' | 'pass' | 'trail' | 'hole' | 'well' | 'tower'   // island features
  | 'stair' | 'trapdoor' | 'shrine' | 'square' | 'thing' | 'spot'   // drawn by their own place

/** The looks a participant's own world may give a door. Any other word is
 *  dropped when the world is read; the door then reads as it always did. */
export const WORLD_LOOK_WORDS = ['door', 'cave', 'pass', 'trail', 'hole', 'well'] as const
export type WorldLookWord = typeof WORLD_LOOK_WORDS[number]
