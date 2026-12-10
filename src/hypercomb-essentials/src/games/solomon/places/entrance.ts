// games/solomon/places/entrance.ts
//
// One shape for every way into a place, whatever kind of place hosts it.
// Nothing new is stored: an entrance is derived from what each place already
// declares. Types only until the readers are written.

import type { EntranceLook, EntranceWay } from './look-words.js'

export interface Entrance {
  /** '<host place>/<entrance id>': the same string a story seat and a path step carry. */
  readonly key: string
  readonly way: EntranceWay
  readonly look: EntranceLook
  /** The host's own label for the thing. */
  readonly name: string
}
