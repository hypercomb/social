// revolucionstyle.com/decor/scene/sub-words.ts
//
// THE JOURNAL WORD'S SUB-WORDS (CT9, documentation/cigar-journal-master-plan.md).
//
//   journal new      start an entry
//   journal posts    the entries posted
//   journal wall     the wall of stills
//   journal here     make this tile open as a journal scene
//   journal unmark   take that off this tile
//   journal off      back to the hexagons
//   journal spread   lay the desk out in full, or back in jwize's composition
//
// Each is a thin emitter: the queen says it was asked for, as the effect
// `journal:<word>`, and the package that owns it answers. Sent with replay, so
// a bee that sleeps until the effect still hears it when it wakes. The queen
// answers `new` (the entry tile, journal/entry/entry-create.ts), `here`,
// `unmark`, `off` and `posts` herself; the wall's own bee answers `wall`;
// the scene's setting seam answers `spread` (scene/seams/setting.ts), which
// keeps the arrangement on the journal's `setting` tile beside its room,
// and the queen brings the scene up so it is seen.
//
// NO SUB-WORD IS A BEHAVIOUR WORD OF ITS OWN: the command line runs every
// behaviour word on a line as its own act. The word that takes the mark off
// was `remove`, which is also the hive's own word for removing tiles; it is
// `unmark` since W1-27 (journal.queen.spec.ts counts the collisions: none).
//
// AN ASK IS ANSWERED ONCE. Replay is how a sleeping answerer hears the ask
// that woke it, and it is also how a listener that subscribes later (a bee
// turned back on, a second listener, a drone made again after dispose) hears
// the last ask again, long after it was answered. So every ask carries `at`,
// its own identity: an answerer acts at most once for each `at`, and a replay
// of an ask it has answered changes nothing.
//
// Kept apart from the queen so a package that answers one can import the
// names without loading the queen.

export const JOURNAL_SUB_WORDS = ['new', 'posts', 'wall', 'here', 'unmark', 'off', 'spread'] as const

export type JournalSubWord = typeof JOURNAL_SUB_WORDS[number]

/** What a sub-word's effect carries: the word, the tile it was said on,
 *  whatever followed it on the line, and the ask's own identity. */
export interface JournalSubWordAsked {
  readonly word: JournalSubWord
  readonly segments: readonly string[]
  readonly rest: string
  /** When it was asked, in milliseconds: never the same for two asks, so an
   *  answerer tells a new ask from the replay of one it has answered. */
  readonly at: number
}

/** The effect a sub-word is emitted as. */
export const journalSubWordEffect = (word: JournalSubWord): string => `journal:${word}`

/** The sub-word a verb is, if it is one. `close` is said for `off`, as before. */
export function journalSubWord(verb: string): JournalSubWord | null {
  const word = verb === 'close' ? 'off' : verb
  return (JOURNAL_SUB_WORDS as readonly string[]).includes(word) ? word as JournalSubWord : null
}

let lastAt = 0

/** A new ask's `at`: the time now, moved on by a millisecond when two asks
 *  fall in the same one, so no two asks share it. */
export function journalSubWordAt(): number {
  lastAt = Math.max(Date.now(), lastAt + 1)
  return lastAt
}

// THE SCENE'S WORDS STILL OWED TO ITS FRAGMENT. `posts` and `spread` say seven
// words the scene's fragment (words/words.json) does not hold yet: that file
// is not this package's to write, so their text in all fourteen locales waits
// for the words steward (.tmp/W3-R20/scene-words-7-keys.patch). Until it lands
// a reader of these keys asks the fragment loosely and falls back to the key;
// once it lands, the fragment answers and this list can go.
export const SCENE_WORDS_OWED = [
  'journal.scene.example.posts',
  'journal.scene.example.spread',
  'journal.scene.posts.first',
  'journal.scene.spread.out',
  'journal.scene.spread.composed',
  'journal.scene.spread.root',
  'journal.scene.spread.unkept',
] as const

export type SceneWordOwed = typeof SCENE_WORDS_OWED[number]

/** A scene word's English from its fragment, or the key itself while the
 *  fragment does not hold it yet (SCENE_WORDS_OWED). */
export const sceneEnglish = (fragment: Readonly<Record<string, string>>, key: string): string => fragment[key] ?? key
