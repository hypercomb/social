// /journal — the journal as a scene.
//
//   /journal         open or close the scene on the tile you stand on
//   /journal new     start a new smoke in the journal you stand in, and open it
//   /journal posts   the entries posted (answered by the posts package)
//   /journal wall    the wall: everyone's smokes (answered by the wall's bee)
//   /journal here    make this tile open as a journal scene
//   /journal unmark  take that off this tile
//   /journal off     back to the hexagons
//
// Each sub-word is a thin emitter (CT9, sub-words.ts): the queen emits
// `journal:<word>` and whatever owns it answers. `new`, `here`, `unmark` and
// `off` are answered here; `wall` by the wall's own bee (journal/wall/
// journal-wall.drone.ts). Nothing answers `posts` yet (W2-17), so until
// something does it still does what any other word after `journal` has
// always done: it opens or closes the scene. The line offers every form that
// is answered (`options`).
//
// A NEW SMOKE (`journal new`) is answered by listening for `journal:new`, not
// inside `execute`, because the line is not the only way it is asked: the
// wall's empty invitation asks it too, on the bus. The making is the entry
// tile's own (journal/entry/entry-create.ts, through the entry seam,
// seams/entry.ts): one press, one tile, made in the journal stood in, marked,
// titled and opened. The press is answered once and only while it is fresh,
// so the bus replaying an old ask to this listener makes nothing. What could
// not be done is said in words, with the words to type next. The making's
// code is brought when it is first asked for, never at startup: this file is
// loaded with the word (word/journal-word.drone.ts).
//
// THE JOURNAL'S KINDS. A decoration kind nobody has seen arrives OFF on a hive
// that keeps an on-list, and a view whose kind is off hands the surface
// straight back to the hexagons: the only symptom is that the journal never
// opens. So the queen lights the journal's kinds once, as a cohort
// (`seedCohortOn`), on a hive that has an on-list and did not open dark.
//
// The scene shows the decorations the tile asks for (journal-scene.drone.ts).
// What it asks for are traits: the view's own, which are every word the
// decoration registry answers to (seams/traits.ts), and any the tile has been
// given with the `trait` word. A child tile named for a trait fills it.

import { QueenBee, EffectBus, type QueenUsageExample } from '@hypercomb/core'
import type { VisualBeeRegistry } from '../../../commands/visual-bee-registry.js'
import { listDecorations, removeDecorationAndWait, replaceDecoration } from '../../../commands/decoration-manifest.js'
import { journalWord } from '../../journal/words/journal-words.js'
import { ENABLEMENT_CHANGED, readGlobalOnKinds, seedCohortOn } from '../../../sharing/behavior-enablement.js'
import { DECOR_REGISTRY_KEY, JOURNAL_COHORT, JOURNAL_KIND, JOURNAL_VIEW, type DecorRegistry } from '../kit/decor.js'
import { sceneService } from './scene-host.js'
import { sceneTraits } from './seams/traits.js'
import { journalSubWordAt, journalSubWord, journalSubWordEffect, type JournalSubWordAsked } from './sub-words.js'
import { en as ENGLISH } from './words/words.json'

const HEXAGONS = 'hexagons'
const ICON = 'local_fire_department'
/** The words a participant types to start a new smoke. */
const NEW_SMOKE_COMMAND = `${JOURNAL_VIEW} new`

type ViewModeShape = { mode: string; setMode(next: string): void }
type LineageShape = { explorerSegments?: () => readonly string[] }
type SceneWordKey = keyof typeof ENGLISH

/** A text's `{token}`s filled from the params given. */
const fill = (text: string, params?: Record<string, string | number>): string =>
  text.replace(/\{([A-Za-z0-9_]+)\}/g, (token, name: string) => (params && name in params ? String(params[name]) : token))

/** The scene's word for a key, in the language the hive is speaking; its
 *  English where no language service answers (a spec, a page with no hive),
 *  so a participant never reads the key. */
const sceneWord = (key: SceneWordKey, params?: Record<string, string | number>): string => {
  const said = journalWord(key, params)
  return said !== key ? said : fill(ENGLISH[key], params)
}

/** Say something in the activity log, under the journal's mark. */
const say = (message: string): void => { EffectBus.emit('activity:log', { message, icon: ICON }) }

/** The worked examples the reference surfaces show, each said in the hive's
 *  language when it is read. */
const EXAMPLES: readonly (readonly [string, SceneWordKey])[] = [
  ['/journal', 'journal.scene.example.toggle'],
  ['/journal new', 'journal.scene.example.new'],
  ['/journal here', 'journal.scene.example.here'],
  ['/journal unmark', 'journal.scene.example.unmark'],
]

export class JournalQueenBee extends QueenBee {
  readonly namespace = 'revolucionstyle.com'
  readonly command = 'journal'
  // PROTOTYPE STAGE — still being played into shape; concealed until
  // /prototypes opens the workshop shelf.
  override slashPrototype = true
  override descriptionKey = 'slash.journal'
  override description = 'The journal as a scene — its decorations in three dimensions, to turn, draw on and knock the ash from'
  // The forms the line offers: every sub-word something answers. `posts`
  // joins them when the package that answers it arrives.
  override options = ['new', 'wall', 'here', 'unmark', 'off']

  constructor() {
    super()
    // Read each time it is asked, so the examples follow the hive's language.
    Object.defineProperty(this, 'examples', {
      configurable: true,
      enumerable: true,
      get: (): readonly QueenUsageExample[] => EXAMPLES.map(([input, key]) => ({ input, result: sceneWord(key) })),
    })
  }

  protected async execute(args: string): Promise<void> {
    const [verb = ''] = args.trim().toLowerCase().split(/\s+/, 1)
    const segments = [...(sceneService<LineageShape>('@hypercomb.social/Lineage')?.explorerSegments?.() ?? [])]

    // Say which sub-word was asked for, for whatever answers it.
    const word = journalSubWord(verb)
    if (word) {
      const asked: JournalSubWordAsked = { word, segments, rest: args.trim().replace(/^\S+\s*/, ''), at: journalSubWordAt() }
      EffectBus.emit(journalSubWordEffect(word), asked)
    }

    if (word === 'here') {
      await replaceDecoration({
        kind: JOURNAL_KIND,
        appliesTo: segments,
        segments,
        payload: { version: 1 },
        mark: 'persistent',
      })
      say(sceneWord('journal.scene.here'))
      return
    }
    if (word === 'unmark') {
      const existing = await listDecorations({ kind: JOURNAL_KIND, segments })
      await Promise.all(existing.map(record => removeDecorationAndWait({ sig: record.sig, segments })))
      if (existing.length) say(sceneWord('journal.scene.unmark'))
      return
    }
    // Answered by what listens for them: a new smoke below, the wall by its
    // own bee. Neither opens or closes the scene as well.
    if (word === 'new' || word === 'wall') return
    // `posts` is said above and, with nothing answering it yet, goes on as
    // any other word does: the scene opens or closes.

    const vm = sceneService<ViewModeShape>('@hypercomb.social/ViewMode')
    if (!vm) return
    if (word === 'off') { vm.setMode(HEXAGONS); return }
    vm.setMode(vm.mode === JOURNAL_VIEW ? HEXAGONS : JOURNAL_VIEW)
  }
}

// ── a new smoke ─────────────────────────────────────────────────────────

/** What each refusal of the making is said as; a press not answered (none,
 *  stale, or answered already) is said as nothing. */
const REFUSED: Readonly<Record<string, SceneWordKey>> = {
  visitor: 'journal.scene.new.refusal.visitor',
  place: 'journal.scene.new.refusal.place',
  hive: 'journal.scene.new.refusal.hive',
  cigar: 'journal.scene.new.refusal.cigar',
  entry: 'journal.scene.new.refusal.entry',
  name: 'journal.scene.new.refusal.name',
  taken: 'journal.scene.new.refusal.taken',
  unread: 'journal.scene.new.refusal.unread',
  store: 'journal.scene.new.refusal.store',
  commit: 'journal.scene.new.refusal.commit',
  unlanded: 'journal.scene.new.refusal.unlanded',
}

/**
 * Answer `journal new`, however it was asked: make the entry tile in the
 * journal stood in and open the scene on it (seams/entry.ts `begin`). At the
 * hive's root there is no journal to start one in, and nothing is made.
 * Never throws.
 */
async function startSmoke(asked: JournalSubWordAsked | undefined): Promise<void> {
  try {
    const [{ sceneEntry }, { readPress }] = await Promise.all([
      import('./seams/entry.js'),
      import('../../journal/entry/entry-create.js'),
    ])
    // A replay of an ask already answered, or one gone stale, says nothing.
    if (readPress(asked) !== 'fresh') return
    const segments = Array.isArray(asked?.segments) ? asked.segments : []
    if (!segments.length) { say(sceneWord('journal.scene.new.root', { command: NEW_SMOKE_COMMAND })); return }
    const made = await sceneEntry.begin({ at: asked!.at, segments })
    if (made.ok || made.refusal === 'press') return
    const key = REFUSED[made.refusal]
    say(key ? sceneWord(key, { command: NEW_SMOKE_COMMAND }) : sceneWord('journal.scene.new.failed', { command: NEW_SMOKE_COMMAND }))
  } catch (error) {
    console.warn('[journal] a new smoke could not be started:', error)
    say(sceneWord('journal.scene.new.failed', { command: NEW_SMOKE_COMMAND }))
  }
}
EffectBus.on<JournalSubWordAsked>(journalSubWordEffect('new'), asked => { void startSmoke(asked) })

// ── the journal's kinds ─────────────────────────────────────────────────

/** A kind nobody has seen is globally off, and a view that is off hands the
 *  surface straight back to the hexagons. Light it once, after the on-list
 *  exists, and never on a hive that opened dark. */
const lightJournalOnce = (): void => {
  if (!readGlobalOnKinds()) return
  seedCohortOn(JOURNAL_COHORT, [JOURNAL_KIND])
}
lightJournalOnce()
EffectBus.on(ENABLEMENT_CHANGED, lightJournalOnce)

/** How the hive knows the view: its word, its mark, and what it asks for.
 *  The word's own bee registers this and the queen (word/journal-word.drone.ts):
 *  a word is wired by the behaviour it belongs to, never by itself. */
export const JOURNAL_QUEEN_KEY = '@revolucionstyle.com/JournalQueenBee'

export const journalView: Parameters<VisualBeeRegistry['register']>[0] = {
  view: JOURNAL_VIEW,
  slashCommand: '/journal',
  iconName: ICON,
  toggleIcon: ICON,
  behavior: 'render',
  decorationKind: JOURNAL_KIND,
  labelKey: 'view.journal',
  descriptionKey: 'view.journal.description',
  queenKey: JOURNAL_QUEEN_KEY,
  // What the scene asks for: every word the decoration registry answers to,
  // read each time it is asked, so an artifact registered later is asked for
  // too. Each has the view's own version, so a tile with no children still
  // shows them; a child of that name replaces it.
  get traits() {
    return sceneTraits.of(sceneService<DecorRegistry>(DECOR_REGISTRY_KEY))
  },
  // Nothing to author first: the scene is drawn from the tile's traits.
  attachable: true,
  scope: 'node',
  pheromones: ['platform:desktop', 'platform:mobile'],
  // What a published door whose root opens as the journal must bring for its
  // first view, besides the view arbiter and this queen (sharing/
  // arrival-derive.ts): the journal's word, the registry, every artifact's
  // bee and the trait provider the scene reads through. The same keys as the
  // lifecycle seam's `arrival` (seams/lifecycle.ts): the word's bee may not
  // import that seam, so they are stated here. Never the scene's own key, nor
  // any sleeping bee's: a key named anywhere keeps that bee awake.
  arrival: [
    '@revolucionstyle.com/JournalWordDrone',
    '@revolucionstyle.com/DecorRegistryDrone',
    '@revolucionstyle.com/CigarDecorDrone',
    '@revolucionstyle.com/ScrollDecorDrone',
    '@revolucionstyle.com/SealDecorDrone',
    '@revolucionstyle.com/HeaderDecorDrone',
    '@revolucionstyle.com/PenDecorDrone',
    '@diamondcoreprocessor.com/TraitQueenBee',
  ],
}
