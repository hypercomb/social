// revolucionstyle.com/journal/entry/visitor-desk.ts
//
// THE DESK A VISITOR WRITES ON (D-51): their own entries, laid over a site
// they only read.
//
// A published site stands in a visitor's shell as a preview, and the hive
// commits nothing while one is up (history/layer-committer.drone.ts): what is
// shown is someone else's, and stays so. So a visitor's entries are never
// written into the tree. They are held here, by place, in the page's memory,
// and an entry's readers and writers are handed a hive that looks here first.
//
//   · A new entry is held here, beside what the site shows.
//   · A change lands only on an entry held here. One of the site's is left as
//     it is: the write resolves and nothing lands, as the hive's own does.
//   · Everything else is read from the hive, unchanged.
//
// What makes them last past the page is visitor-entries.ts.

import { journalVisitorsDesk } from '../door/door-reads.js'

type Layer = Record<string, unknown>
type Update = { segments: readonly string[]; layer: { name?: string; [slot: string]: unknown } }

interface DeskHive {
  readonly history: {
    sign(lineage: { explorerSegments: () => readonly string[] }): Promise<string>
    currentLayerAt(locationSig: string): Promise<Layer | null | undefined>
  }
}

/** One entry on the desk: where it stands, and what its tile would hold. */
export interface DeskEntry { readonly at: readonly string[]; readonly layer: Layer }

const keyOf = (at: readonly string[]): string => at.join('/')
/** By the entry's place, in the order they were made. */
const desk = new Map<string, DeskEntry>()
/** The same places as the history signs them. */
const places = new Map<string, string>()

export const visitorDesk = {
  has: (at: readonly string[]): boolean => desk.has(keyOf(at)),

  /** The entries written at a journal, oldest first. */
  under: (home: readonly string[]): DeskEntry[] =>
    [...desk.values()].filter(one => keyOf(one.at.slice(0, -1)) === keyOf(home)),

  /** Take one off; what is answered puts it back. */
  take(at: readonly string[]): DeskEntry | null {
    const one = desk.get(keyOf(at)) ?? null
    desk.delete(keyOf(at))
    return one
  },

  put(one: DeskEntry): void { desk.set(keyOf(one.at), one) },

  forget(): void { desk.clear(); places.clear() },
}

/** A hive with the visitor's desk laid over it; the hive itself on any other shell. */
export function overVisitorsDesk<Hive extends DeskHive & { readonly committer: object }>(hive: Hive, visitor = journalVisitorsDesk()): Hive {
  if (!visitor) return hive
  const lay = async (at: readonly string[], layer: Layer): Promise<void> => {
    const key = keyOf(at)
    places.set(await hive.history.sign({ explorerSegments: () => [...at] }), key)
    desk.set(key, { at: [...at], layer: { ...desk.get(key)?.layer, ...layer } })
  }
  return {
    ...hive,
    history: {
      sign: (lineage: { explorerSegments: () => readonly string[] }) => hive.history.sign(lineage),
      currentLayerAt: async (location: string) => desk.get(places.get(location) ?? '')?.layer ?? hive.history.currentLayerAt(location),
    },
    committer: {
      importTree: async (updates: readonly Update[]) => { for (const one of updates) await lay(one.segments, one.layer) },
      update: async (at: readonly string[], layer: Layer) => { if (visitorDesk.has(at)) await lay(at, layer); return '' },
    },
  }
}
